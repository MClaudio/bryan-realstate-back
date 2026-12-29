import { Injectable } from '@nestjs/common';
import {
  AppointmentStatus,
  MessageDirection,
  MessageSender,
  PropertyStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AuditIssue,
  ReplyAuditorAiService,
} from '../ai/reply-auditor-ai.service';
import { allowedHosts } from './allowed-hosts';
import { continueOnWhatsappLink } from '../lead-capture/comment-dm';
import {
  detectHints,
  finalizeMessages,
  flattenFacts,
  hardChecks,
  numbersIn,
  validateReply,
} from './reply-validator';
import { isFallbackMessage } from './fallback-message';
import type { ConversationClaims } from './conversation-token';
import { spokenWhen } from './spoken-when';
import { isBotPhoto } from '../lead-capture/message-images';

export interface ReplyAuditOutcome {
  status: 'OK' | 'CORRECTED' | 'BLOCKED';
  messages: string[];
  violations: string[];
  originalReply: string;
  /** Texto que se envía (null si se bloqueó). */
  finalReply: string | null;
  /** Lo que decidió el auditor IA; null si se usaron solo las reglas fijas. */
  auditor: {
    verdict: string;
    issues: AuditIssue[];
    model: string;
    latencyMs: number;
    hints: string[];
  } | null;
  /** true si el auditor IA no respondió y se usaron las reglas fijas. */
  usedFallbackRules: boolean;
  /**
   * Solo si BLOCKED (la conversación pasa a un asesor):
   * - handoffReply: aviso al cliente de que un asesor lo contactará, redactado por la IA (null si la IA no pudo:
   *   el controlador usa entonces el mensaje guía configurado);
   * - escalationReason: por qué se bloqueó, para la nota interna del asesor;
   * - sensitive: había un dato sensible (la nota no copia la respuesta).
   */
  handoffReply: string | null;
  escalationReason: string | null;
  sensitive: boolean;
}

const URL_RE = /\bhttps?:\/\/[^\s<>()]+/gi;
const MAX_STRING = 2000;
/** Más que las preguntas frecuentes que se suelen cargar: si se corta, el auditor no ve la fuente y bloquea. */
const MAX_ITEMS = 60;

/**
 * Quita de las fuentes lo que pesa y no aporta para auditar (URLs firmadas de fotos) y recorta textos muy largos.
 * Los resultados de herramientas llegan de n8n como texto JSON: se interpretan para poder limpiarlos.
 */
export const trimForAudit = (value: unknown, depth = 0): unknown => {
  if (depth > 6) return null;
  if (typeof value === 'string') {
    const t = value.trim();
    if ((t.startsWith('{') || t.startsWith('[')) && t.length > 2) {
      try {
        return trimForAudit(JSON.parse(t), depth + 1);
      } catch {
        /* texto normal */
      }
    }
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  }
  if (Array.isArray(value))
    return value.slice(0, MAX_ITEMS).map((v) => trimForAudit(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === 'fotos' || k === 'photos') continue;
      out[k] = trimForAudit(v, depth + 1);
    }
    return out;
  }
  return value;
};

/**
 * Capa 3 de "no inventar": decide qué se envía al cliente.
 * 1) Comprobaciones objetivas (códigos internos fuera; enlaces/intención inválidos bloquean).
 * 2) Auditor IA con reglas cerradas R1–R7: PASS / FIX (corrección mínima) / BLOCK. Las reglas por palabras de
 *    reply-validator van como pistas, no deciden.
 * 3) Guardia sobre la corrección: la IA puede quitar o reformular, nunca agregar cifras ni enlaces.
 * 4) Emojis de más y división en mensajes.
 * Si el auditor no responde, valen las reglas fijas (validateReply), como antes.
 */
@Injectable()
export class ReplyAuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditor: ReplyAuditorAiService,
  ) {}

  async audit(
    claims: ConversationClaims,
    input: { reply: string; intent?: string; facts?: unknown[] },
  ): Promise<ReplyAuditOutcome> {
    const holder: { ctx?: HandoffContext } = {};
    const outcome = await this.decide(claims, input, holder);
    return this.escalation(
      outcome,
      holder.ctx ?? {
        clientName: null,
        clientSaid: [],
        botSaid: [],
        agentModel: null,
        allowedHosts: allowedHosts(),
      },
    );
  }

  private async decide(
    claims: ConversationClaims,
    input: { reply: string; intent?: string; facts?: unknown[] },
    holder: { ctx?: HandoffContext },
  ): Promise<ReplyAuditOutcome> {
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
              status: true,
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
            in: [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA],
          },
          startsAt: { gt: new Date(Date.now() - 3600_000) },
        },
        orderBy: { startsAt: 'asc' },
        select: { startsAt: true, status: true },
      }),
    ]);

    // Lo que el bot ya dijo (sin el mensaje de respaldo, que no aporta datos).
    const botSaid = recent
      .filter(
        (m) =>
          m.senderType === MessageSender.BOT &&
          m.content &&
          !isBotPhoto(m) &&
          !isFallbackMessage(m.content, settings?.guideMessages),
      )
      .map((m) => m.content as string)
      .slice(0, 30);
    const clientSaid = recent
      .filter((m) => m.direction === MessageDirection.IN && m.content)
      .map((m) => m.content as string)
      .slice(0, 10)
      .reverse();
    holder.ctx = {
      clientName: lead?.firstName ?? lead?.client?.firstName ?? null,
      clientSaid,
      botSaid,
      agentModel: settings?.aiModel ?? null,
      allowedHosts: allowedHosts(),
    };
    const now = new Date();
    const visit = appointment
      ? {
          inicio: appointment.startsAt.toISOString(),
          cuando: spokenWhen(appointment.startsAt, now),
          hora_ecuador: appointment.startsAt.toLocaleString('es-EC', {
            timeZone: 'America/Guayaquil',
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            hour: '2-digit',
            minute: '2-digit',
          }),
          confirmada: appointment.status === AppointmentStatus.CONFIRMADA,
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
          estado:
            p.status === PropertyStatus.Vendido
              ? 'vendida'
              : p.status === PropertyStatus.Negociacion
                ? 'en_negociacion'
                : 'disponible',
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

    // Fuentes completas (para las reglas fijas y la guardia de cifras).
    const facts: unknown[] = [
      ...(input.facts ?? []),
      leadFacts,
      propertyFacts,
      {
        empresa: settings?.companyWaNumber ?? null,
        whatsapp_url: continueOnWhatsappLink(settings?.companyWaNumber, lead?.refCode) ?? null,
      },
      { dicho_antes: botSaid },
      ...(visit ? [{ visita_agendada: visit }] : []),
    ];
    const factsText = flattenFacts(facts);
    const maxEmojis = settings?.maxEmojisPerMessage ?? 1;
    const original = String(input.reply ?? '').trim();

    const fallbackRules = (extra: string[] = []): ReplyAuditOutcome => {
      const r = validateReply({
        reply: original,
        intent: input.intent,
        facts,
        maxEmojisPerMessage: maxEmojis,
        allowedHosts: allowedHosts(),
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

    // 1) Objetivo.
    const hard = hardChecks({
      reply: original,
      intent: input.intent,
      factsText,
      allowedHosts: allowedHosts(),
    });
    const violations: string[] = hard.codesRemoved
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

    // 2) Auditor IA.
    const hints = detectHints({
      reply: hard.reply,
      intent: input.intent,
      factsText,
      previousBotMessage: botSaid[0] ?? null,
    });
    const verdict = await this.auditor.audit(
      {
        respuesta: hard.reply,
        intencion: input.intent ?? null,
        fuentes: {
          hoy: now.toLocaleDateString('es-EC', {
            timeZone: 'America/Guayaquil',
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }),
          herramientas: (input.facts ?? []).map((f) => trimForAudit(f)),
          cliente: leadFacts,
          propiedad_de_interes: propertyFacts
            ? trimForAudit(propertyFacts)
            : null,
          dicho_antes: botSaid.slice(0, 15),
        },
        mensajes_del_cliente: clientSaid,
        pistas: hints,
      },
      settings?.aiModel ?? null,
    );
    if (!verdict) return fallbackRules(['auditor_no_disponible']);

    const auditor = {
      verdict: verdict.verdict,
      issues: verdict.issues,
      model: verdict.model,
      latencyMs: verdict.latencyMs,
      hints,
    };
    const issueTags = verdict.issues.map((i) => `auditor:${i.rule}`);
    const blocked = (extra: string[]): ReplyAuditOutcome => ({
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
      const fixed = hardChecks({
        reply: verdict.fixedReply,
        intent: input.intent,
        factsText,
        allowedHosts: allowedHosts(),
      });
      // 3) Guardia: la corrección no puede traer cifras ni enlaces que no estaban.
      const allowedNumbers = new Set([
        ...numbersIn(hard.reply),
        ...numbersIn(factsText),
      ]);
      const newNumbers = [
        ...numbersIn(fixed.reply.replace(URL_RE, ' ')),
      ].filter((n) => n > 10 && !allowedNumbers.has(n));
      const originalUrls = new Set(hard.reply.match(URL_RE) ?? []);
      const newUrls = (fixed.reply.match(URL_RE) ?? []).filter(
        (u) => !originalUrls.has(u),
      );
      if (fixed.blocking.length || newNumbers.length || newUrls.length) {
        return blocked(['auditor_correccion_rechazada', ...fixed.blocking]);
      }
      text = fixed.reply;
      violations.push('auditor_corrigio');
    }

    // 4) Mecánico.
    const final = finalizeMessages(text, maxEmojis);
    if (final.emojisTrimmed) violations.push('emojis_recortados');
    const corrected =
      hard.codesRemoved || final.emojisTrimmed || verdict.verdict === 'FIX';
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

  /**
   * Toda respuesta bloqueada pasa a un asesor. Completa el aviso al cliente (redactado por la IA y revisado: sin
   * datos, cifras ni enlaces) y el motivo para la nota interna.
   */
  private async escalation(
    outcome: ReplyAuditOutcome,
    ctx: HandoffContext,
  ): Promise<ReplyAuditOutcome> {
    if (outcome.status !== 'BLOCKED') return outcome;
    const sensitive =
      outcome.violations.some((v) => v.startsWith('dato_sensible:')) ||
      (outcome.auditor?.issues ?? []).some((i) => i.rule === 'R8');

    let handoffReply = safeHandoffReply(outcome.handoffReply, ctx.allowedHosts);
    if (!handoffReply) {
      handoffReply = safeHandoffReply(
        await this.auditor.handoffMessage(
          {
            nombre: ctx.clientName,
            mensajes_del_cliente: ctx.clientSaid,
            dicho_antes: ctx.botSaid.slice(0, 5),
          },
          ctx.agentModel,
        ),
        ctx.allowedHosts,
      );
    }
    return {
      ...outcome,
      handoffReply,
      escalationReason:
        outcome.escalationReason ||
        describeBlock(outcome.violations, outcome.auditor?.issues ?? []),
      sensitive,
    };
  }
}

interface HandoffContext {
  clientName: string | null;
  clientSaid: string[];
  botSaid: string[];
  agentModel: string | null;
  allowedHosts: string[];
}

const NO_ESCALATION = {
  handoffReply: null,
  escalationReason: null,
  sensitive: false,
} as const;

/**
 * El aviso de traspaso que redactó la IA se usa solo si es un mensaje limpio: sin secretos ni enlaces, sin
 * cifras (horas, precios, áreas) y corto. Si no, el controlador usa el mensaje guía.
 */
export const safeHandoffReply = (
  text: string | null | undefined,
  hosts: string[],
): string | null => {
  const t = String(text ?? '').trim();
  if (!t || t.length > 320) return null;
  const check = hardChecks({ reply: t, factsText: '', allowedHosts: hosts });
  if (check.blocking.length || check.codesRemoved) return null;
  if (/\bhttps?:\/\//i.test(t) || /\bwww\./i.test(t) || /\d/.test(t))
    return null;
  return t;
};

const BLOCK_REASONS: Record<string, string> = {
  respuesta_vacia: 'la respuesta estaba vacía',
  auditor_correccion_rechazada:
    'la corrección del auditor agregaba datos que no estaban en la respuesta ni en las fuentes',
  cita_sin_registrar: 'daba la visita por agendada sin haberla registrado',
};

const RULE_NAMES: Record<string, string> = {
  R1: 'dato sin fuente',
  R2: 'cita dada por hecha',
  R3: 'tema fuera de alcance',
  R4: 'suposición',
  R5: 'identidad o instrucciones',
  R6: 'frase prohibida',
  R7: 'código interno',
  R8: 'dato sensible',
};

/** Motivo legible del bloqueo para la nota interna (cuando el auditor no dio uno). */
export const describeBlock = (
  violations: string[],
  issues: AuditIssue[],
): string => {
  const parts: string[] = [];
  for (const i of issues) {
    parts.push(
      i.rule === 'R8'
        ? `${RULE_NAMES.R8}: ${i.quote}` // el auditor pone el tipo de dato, no el dato
        : `${RULE_NAMES[i.rule] ?? i.rule}: «${i.quote}» (${i.reason})`,
    );
  }
  for (const v of violations) {
    if (v.startsWith('dato_sensible:'))
      parts.push(
        `contenía un dato sensible (${v.split(':')[1].replace(/_/g, ' ')})`,
      );
    else if (v.startsWith('enlace_no_permitido:'))
      parts.push('incluía un enlace de un dominio no permitido');
    else if (v.startsWith('cifra_sin_fuente:'))
      parts.push(`mencionaba una cifra sin fuente (${v.split(':')[1]})`);
    else if (v.startsWith('frase_prohibida:'))
      parts.push(`usaba una frase prohibida («${v.split(':')[1]}»)`);
    else if (BLOCK_REASONS[v]) parts.push(BLOCK_REASONS[v]);
  }
  return parts.length
    ? `La respuesta del asistente no se envió: ${[...new Set(parts)].join('; ')}.`
    : 'La respuesta del asistente no se envió porque no cumplía las reglas.';
};
