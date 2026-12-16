"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.describeBlock = exports.safeHandoffReply = exports.ReplyAuditService = exports.trimForAudit = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const reply_auditor_ai_service_1 = require("../ai/reply-auditor-ai.service");
const allowed_hosts_1 = require("./allowed-hosts");
const reply_validator_1 = require("./reply-validator");
const fallback_message_1 = require("./fallback-message");
const URL_RE = /\bhttps?:\/\/[^\s<>()]+/gi;
const MAX_STRING = 2000;
const trimForAudit = (value, depth = 0) => {
    if (depth > 6)
        return null;
    if (typeof value === 'string') {
        const t = value.trim();
        if ((t.startsWith('{') || t.startsWith('[')) && t.length > 2) {
            try {
                return (0, exports.trimForAudit)(JSON.parse(t), depth + 1);
            }
            catch {
            }
        }
        return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
    }
    if (Array.isArray(value))
        return value.slice(0, 20).map((v) => (0, exports.trimForAudit)(v, depth + 1));
    if (value && typeof value === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
            if (k === 'fotos' || k === 'photos')
                continue;
            out[k] = (0, exports.trimForAudit)(v, depth + 1);
        }
        return out;
    }
    return value;
};
exports.trimForAudit = trimForAudit;
let ReplyAuditService = class ReplyAuditService {
    prisma;
    auditor;
    constructor(prisma, auditor) {
        this.prisma = prisma;
        this.auditor = auditor;
    }
    async audit(claims, input) {
        const holder = {};
        const outcome = await this.decide(claims, input, holder);
        return this.escalation(outcome, holder.ctx ?? {
            clientName: null,
            clientSaid: [],
            botSaid: [],
            agentModel: null,
            allowedHosts: (0, allowed_hosts_1.allowedHosts)(),
        });
    }
    async decide(claims, input, holder) {
        const { lid, cid } = claims;
        const [settings, lead, recent, appointment] = await Promise.all([
            this.prisma.leadCaptureSettings.findFirst(),
            this.prisma.lead.findUnique({
                where: { id: lid },
                select: {
                    firstName: true,
                    lastName: true,
                    email: true,
                    refCode: true,
                    phone: true,
                    property: {
                        select: {
                            propertyType: true,
                            referenceSector: true,
                            landArea: true,
                            constructionArea: true,
                            price: true,
                            basicServices: true,
                            topography: true,
                            zone: true,
                            cityTime: true,
                            publicShortDescription: true,
                            publicLongDescription: true,
                            city: { select: { name: true } },
                        },
                    },
                    client: {
                        select: {
                            firstName: true,
                            lastName: true,
                            email: true,
                            phone: true,
                        },
                    },
                },
            }),
            this.prisma.message.findMany({
                where: { conversationId: cid },
                orderBy: { sentAt: 'desc' },
                take: 40,
                select: { content: true, direction: true, senderType: true },
            }),
            this.prisma.appointment.findFirst({
                where: {
                    leadId: lid,
                    status: {
                        in: [client_1.AppointmentStatus.AGENDADA, client_1.AppointmentStatus.CONFIRMADA],
                    },
                    startsAt: { gt: new Date(Date.now() - 3600_000) },
                },
                orderBy: { startsAt: 'asc' },
                select: { startsAt: true, status: true },
            }),
        ]);
        const botSaid = recent
            .filter((m) => m.senderType === client_1.MessageSender.BOT &&
            m.content &&
            !(0, fallback_message_1.isFallbackMessage)(m.content, settings?.guideMessages))
            .map((m) => m.content)
            .slice(0, 30);
        const clientSaid = recent
            .filter((m) => m.direction === client_1.MessageDirection.IN && m.content)
            .map((m) => m.content)
            .slice(0, 10)
            .reverse();
        holder.ctx = {
            clientName: lead?.firstName ?? lead?.client?.firstName ?? null,
            clientSaid,
            botSaid,
            agentModel: settings?.aiModel ?? null,
            allowedHosts: (0, allowed_hosts_1.allowedHosts)(),
        };
        const visit = appointment
            ? {
                inicio: appointment.startsAt.toISOString(),
                hora_ecuador: appointment.startsAt.toLocaleString('es-EC', {
                    timeZone: 'America/Guayaquil',
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                }),
                confirmada: appointment.status === client_1.AppointmentStatus.CONFIRMADA,
            }
            : null;
        const leadFacts = lead
            ? {
                nombre: lead.firstName ?? lead.client?.firstName ?? null,
                apellido: lead.lastName ?? lead.client?.lastName ?? null,
                correo: lead.email ?? lead.client?.email ?? null,
                telefono: lead.client?.phone ?? lead.phone ?? null,
                visita_agendada: visit,
            }
            : null;
        const p = lead?.property;
        const propertyFacts = p
            ? {
                tipo: p.propertyType,
                canton: p.city?.name ?? null,
                sector: p.referenceSector,
                area_terreno_m2: Number(p.landArea) || null,
                area_construccion_m2: Number(p.constructionArea) || null,
                precio_usd: Number(p.price) || null,
                servicios_basicos: p.basicServices,
                topografia: p.topography,
                zona: p.zone,
                minutos_al_centro: p.cityTime,
                descripcion: p.publicShortDescription,
                descripcion_larga: p.publicLongDescription,
            }
            : null;
        const facts = [
            ...(input.facts ?? []),
            leadFacts,
            propertyFacts,
            { empresa: settings?.companyWaNumber ?? null },
            { dicho_antes: botSaid },
            ...(visit ? [{ visita_agendada: visit }] : []),
        ];
        const factsText = (0, reply_validator_1.flattenFacts)(facts);
        const maxEmojis = settings?.maxEmojisPerMessage ?? 1;
        const original = String(input.reply ?? '').trim();
        const fallbackRules = (extra = []) => {
            const r = (0, reply_validator_1.validateReply)({
                reply: original,
                intent: input.intent,
                facts,
                maxEmojisPerMessage: maxEmojis,
                allowedHosts: (0, allowed_hosts_1.allowedHosts)(),
                previousBotMessage: botSaid[0] ?? null,
            });
            return {
                ...NO_ESCALATION,
                status: r.status,
                messages: r.messages,
                violations: [...extra, ...r.violations],
                originalReply: original,
                finalReply: r.status === 'BLOCKED' ? null : r.messages.join('\n\n'),
                auditor: null,
                usedFallbackRules: true,
            };
        };
        const hard = (0, reply_validator_1.hardChecks)({
            reply: original,
            intent: input.intent,
            factsText,
            allowedHosts: (0, allowed_hosts_1.allowedHosts)(),
        });
        const violations = hard.codesRemoved
            ? ['codigo_interno_quitado']
            : [];
        if (hard.blocking.length) {
            return {
                ...NO_ESCALATION,
                status: 'BLOCKED',
                messages: [],
                violations: [...violations, ...hard.blocking],
                originalReply: original,
                finalReply: null,
                auditor: null,
                usedFallbackRules: false,
            };
        }
        const hints = (0, reply_validator_1.detectHints)({
            reply: hard.reply,
            intent: input.intent,
            factsText,
            previousBotMessage: botSaid[0] ?? null,
        });
        const verdict = await this.auditor.audit({
            respuesta: hard.reply,
            intencion: input.intent ?? null,
            fuentes: {
                herramientas: (input.facts ?? []).map((f) => (0, exports.trimForAudit)(f)),
                cliente: leadFacts,
                propiedad_de_interes: propertyFacts
                    ? (0, exports.trimForAudit)(propertyFacts)
                    : null,
                dicho_antes: botSaid.slice(0, 15),
            },
            mensajes_del_cliente: clientSaid,
            pistas: hints,
        }, settings?.aiModel ?? null);
        if (!verdict)
            return fallbackRules(['auditor_no_disponible']);
        const auditor = {
            verdict: verdict.verdict,
            issues: verdict.issues,
            model: verdict.model,
            latencyMs: verdict.latencyMs,
            hints,
        };
        const issueTags = verdict.issues.map((i) => `auditor:${i.rule}`);
        const blocked = (extra) => ({
            ...NO_ESCALATION,
            status: 'BLOCKED',
            messages: [],
            violations: [...violations, ...issueTags, ...extra],
            originalReply: original,
            finalReply: null,
            auditor,
            usedFallbackRules: false,
        });
        if (verdict.verdict === 'BLOCK') {
            return {
                ...blocked(['auditor_bloqueo']),
                handoffReply: verdict.handoffReply || null,
                escalationReason: verdict.advisorNote || null,
            };
        }
        let text = hard.reply;
        if (verdict.verdict === 'FIX') {
            const fixed = (0, reply_validator_1.hardChecks)({
                reply: verdict.fixedReply,
                intent: input.intent,
                factsText,
                allowedHosts: (0, allowed_hosts_1.allowedHosts)(),
            });
            const allowedNumbers = new Set([
                ...(0, reply_validator_1.numbersIn)(hard.reply),
                ...(0, reply_validator_1.numbersIn)(factsText),
            ]);
            const newNumbers = [
                ...(0, reply_validator_1.numbersIn)(fixed.reply.replace(URL_RE, ' ')),
            ].filter((n) => n > 10 && !allowedNumbers.has(n));
            const originalUrls = new Set(hard.reply.match(URL_RE) ?? []);
            const newUrls = (fixed.reply.match(URL_RE) ?? []).filter((u) => !originalUrls.has(u));
            if (fixed.blocking.length || newNumbers.length || newUrls.length) {
                return blocked(['auditor_correccion_rechazada', ...fixed.blocking]);
            }
            text = fixed.reply;
            violations.push('auditor_corrigio');
        }
        const final = (0, reply_validator_1.finalizeMessages)(text, maxEmojis);
        if (final.emojisTrimmed)
            violations.push('emojis_recortados');
        const corrected = hard.codesRemoved || final.emojisTrimmed || verdict.verdict === 'FIX';
        return {
            ...NO_ESCALATION,
            status: corrected ? 'CORRECTED' : 'OK',
            messages: final.messages,
            violations: [...violations, ...issueTags],
            originalReply: original,
            finalReply: final.messages.join('\n\n'),
            auditor,
            usedFallbackRules: false,
        };
    }
    async escalation(outcome, ctx) {
        if (outcome.status !== 'BLOCKED')
            return outcome;
        const sensitive = outcome.violations.some((v) => v.startsWith('dato_sensible:')) ||
            (outcome.auditor?.issues ?? []).some((i) => i.rule === 'R8');
        let handoffReply = (0, exports.safeHandoffReply)(outcome.handoffReply, ctx.allowedHosts);
        if (!handoffReply) {
            handoffReply = (0, exports.safeHandoffReply)(await this.auditor.handoffMessage({
                nombre: ctx.clientName,
                mensajes_del_cliente: ctx.clientSaid,
                dicho_antes: ctx.botSaid.slice(0, 5),
            }, ctx.agentModel), ctx.allowedHosts);
        }
        return {
            ...outcome,
            handoffReply,
            escalationReason: outcome.escalationReason ||
                (0, exports.describeBlock)(outcome.violations, outcome.auditor?.issues ?? []),
            sensitive,
        };
    }
};
exports.ReplyAuditService = ReplyAuditService;
exports.ReplyAuditService = ReplyAuditService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        reply_auditor_ai_service_1.ReplyAuditorAiService])
], ReplyAuditService);
const NO_ESCALATION = {
    handoffReply: null,
    escalationReason: null,
    sensitive: false,
};
const safeHandoffReply = (text, hosts) => {
    const t = String(text ?? '').trim();
    if (!t || t.length > 320)
        return null;
    const check = (0, reply_validator_1.hardChecks)({ reply: t, factsText: '', allowedHosts: hosts });
    if (check.blocking.length || check.codesRemoved)
        return null;
    if (/\bhttps?:\/\//i.test(t) || /\bwww\./i.test(t) || /\d/.test(t))
        return null;
    return t;
};
exports.safeHandoffReply = safeHandoffReply;
const BLOCK_REASONS = {
    respuesta_vacia: 'la respuesta estaba vacía',
    auditor_correccion_rechazada: 'la corrección del auditor agregaba datos que no estaban en la respuesta ni en las fuentes',
    cita_sin_registrar: 'daba la visita por agendada sin haberla registrado',
};
const RULE_NAMES = {
    R1: 'dato sin fuente',
    R2: 'cita dada por hecha',
    R3: 'tema fuera de alcance',
    R4: 'suposición',
    R5: 'identidad o instrucciones',
    R6: 'frase prohibida',
    R7: 'código interno',
    R8: 'dato sensible',
};
const describeBlock = (violations, issues) => {
    const parts = [];
    for (const i of issues) {
        parts.push(i.rule === 'R8'
            ? `${RULE_NAMES.R8}: ${i.quote}`
            : `${RULE_NAMES[i.rule] ?? i.rule}: «${i.quote}» (${i.reason})`);
    }
    for (const v of violations) {
        if (v.startsWith('dato_sensible:'))
            parts.push(`contenía un dato sensible (${v.split(':')[1].replace(/_/g, ' ')})`);
        else if (v.startsWith('enlace_no_permitido:'))
            parts.push('incluía un enlace de un dominio no permitido');
        else if (v.startsWith('cifra_sin_fuente:'))
            parts.push(`mencionaba una cifra sin fuente (${v.split(':')[1]})`);
        else if (v.startsWith('frase_prohibida:'))
            parts.push(`usaba una frase prohibida («${v.split(':')[1]}»)`);
        else if (BLOCK_REASONS[v])
            parts.push(BLOCK_REASONS[v]);
    }
    return parts.length
        ? `La respuesta del asistente no se envió: ${[...new Set(parts)].join('; ')}.`
        : 'La respuesta del asistente no se envió porque no cumplía las reglas.';
};
exports.describeBlock = describeBlock;
//# sourceMappingURL=reply-audit.service.js.map