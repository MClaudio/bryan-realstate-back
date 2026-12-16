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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var AgentToolsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentToolsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const files_service_1 = require("../files/files.service");
const recommendations_queue_service_1 = require("../recommendations/recommendations-queue.service");
const capture_core_service_1 = require("../lead-capture/capture-core.service");
const keyword_matcher_service_1 = require("../lead-capture/keyword-matcher.service");
const text_utils_1 = require("../recommendations/text-utils");
const client_profile_1 = require("./client-profile");
const property_labels_1 = require("./property-labels");
const appointment_advisor_notices_service_1 = require("../outreach/appointment-advisor-notices.service");
const phone_1 = require("../lead-capture/utils/phone");
const PUBLIC_PROPERTY_SELECT = {
    id: true,
    code: true,
    propertyType: true,
    referenceSector: true,
    landArea: true,
    constructionArea: true,
    price: true,
    hasBasicServices: true,
    basicServices: true,
    topography: true,
    zone: true,
    cityTime: true,
    publicShortDescription: true,
    publicLongDescription: true,
    locationUrl: true,
    city: { select: { name: true } },
};
const toPublic = (p) => ({
    codigo: p.code,
    tipo: property_labels_1.TYPE_LABEL[p.propertyType],
    canton: p.city?.name ?? null,
    sector: p.referenceSector ?? null,
    area_terreno_m2: Number(p.landArea) || null,
    area_construccion_m2: Number(p.constructionArea) || null,
    precio_usd: Number(p.price),
    servicios_basicos: p.hasBasicServices
        ? Array.isArray(p.basicServices)
            ? p.basicServices
            : []
        : [],
    topografia: p.topography,
    zona: p.zone,
    minutos_al_centro: p.cityTime ?? null,
    descripcion: p.publicShortDescription ?? null,
});
const parseType = (raw) => {
    const t = (0, text_utils_1.normalizeText)(raw ?? '');
    if (!t)
        return null;
    if (t.includes('casa') && t.includes('terreno'))
        return client_1.PropertyType.Casa_y_terreno;
    if (t.includes('depart'))
        return client_1.PropertyType.Departamento;
    if (t.includes('finca') || t.includes('quinta'))
        return client_1.PropertyType.Finca;
    if (t.includes('lote'))
        return client_1.PropertyType.Lote;
    if (t.includes('terreno'))
        return client_1.PropertyType.Terreno;
    if (t.includes('casa'))
        return client_1.PropertyType.Casa;
    return null;
};
let AgentToolsService = AgentToolsService_1 = class AgentToolsService {
    prisma;
    files;
    recommendations;
    core;
    advisorNotices;
    logger = new common_1.Logger(AgentToolsService_1.name);
    constructor(prisma, files, recommendations, core, advisorNotices) {
        this.prisma = prisma;
        this.files = files;
        this.recommendations = recommendations;
        this.core = core;
        this.advisorNotices = advisorNotices;
    }
    async rememberInterest(claims, property, por) {
        const { count } = await this.prisma.lead.updateMany({
            where: { id: claims.lid, propertyId: null },
            data: { propertyId: property.id },
        });
        if (count)
            await this.core.addEvent(claims.lid, 'propiedad_interes', { codigo: property.code, por }, 'bot');
    }
    async searchProperties(input, claims) {
        const type = parseType(input.tipo);
        const where = {
            ...keyword_matcher_service_1.OFFERABLE_PROPERTY,
            ...(type ? { propertyType: type } : {}),
            ...(input.canton
                ? {
                    city: {
                        name: { contains: input.canton.trim(), mode: 'insensitive' },
                    },
                }
                : {}),
            ...(input.precioMax || input.precioMin
                ? {
                    price: {
                        ...(input.precioMax ? { lte: input.precioMax } : {}),
                        ...(input.precioMin ? { gte: input.precioMin } : {}),
                    },
                }
                : {}),
        };
        const rows = await this.prisma.property.findMany({
            where,
            select: PUBLIC_PROPERTY_SELECT,
            orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
            take: 5,
        });
        if (claims && rows.length === 1)
            await this.rememberInterest(claims, rows[0], 'busqueda');
        return {
            total: rows.length,
            propiedades: rows.map(toPublic),
            nota: rows.length
                ? 'Usa solo estos datos. Si falta un dato, di que no lo tienes confirmado.'
                : 'No hay propiedades disponibles con esos filtros. No inventes alternativas.',
        };
    }
    async propertyDetail(code, claims) {
        const property = await this.prisma.property.findFirst({
            where: {
                ...keyword_matcher_service_1.OFFERABLE_PROPERTY,
                code: { equals: code.trim(), mode: 'insensitive' },
            },
            select: {
                ...PUBLIC_PROPERTY_SELECT,
                files: {
                    where: { fileType: 'image' },
                    orderBy: { sortOrder: 'asc' },
                    take: 6,
                    select: { file: { select: { id: true, path: true } } },
                },
            },
        });
        if (!property) {
            return {
                encontrada: false,
                nota: `No hay una propiedad disponible con el código ${code}.`,
            };
        }
        if (claims)
            await this.rememberInterest(claims, property, 'detalle');
        const fotos = [];
        for (const pf of property.files) {
            try {
                const { url } = await this.files.getPublicUrl(pf.file);
                if (url && /^https?:\/\//.test(url))
                    fotos.push(url);
            }
            catch {
            }
        }
        return {
            encontrada: true,
            ...toPublic(property),
            descripcion_larga: property.publicLongDescription ?? null,
            ubicacion_maps: property.locationUrl || null,
            fotos,
        };
    }
    async companyInfo(topic) {
        const [config, faq] = await Promise.all([
            this.prisma.configuration.findFirst({
                select: {
                    companyName: true,
                    phone: true,
                    email: true,
                    facebookProfile: true,
                    instagramProfile: true,
                    youtubeProfile: true,
                    whatsappLink: true,
                },
            }),
            this.prisma.companyFaq.findMany({
                where: { isActive: true, ...(topic ? { topic } : {}) },
                orderBy: [{ topic: 'asc' }, { sortOrder: 'asc' }],
                select: { topic: true, question: true, answer: true },
            }),
        ]);
        return {
            empresa: config ?? null,
            preguntas_frecuentes: faq,
            nota: 'Solo puedes decir lo que aparece aquí sobre la empresa. Si no está, dilo y ofrece un asesor.',
        };
    }
    async evidence(claims, messageId) {
        const message = await this.prisma.message.findUnique({
            where: { id: messageId },
            select: {
                content: true,
                direction: true,
                conversation: { select: { leadId: true } },
            },
        });
        if (!message ||
            message.direction !== client_1.MessageDirection.IN ||
            message.conversation.leadId !== claims.lid) {
            throw new common_1.BadRequestException('evidenceMessageId no corresponde a un mensaje del cliente en esta conversación.');
        }
        return message.content ?? '';
    }
    async loadLead(claims) {
        const lead = await this.prisma.lead.findUnique({
            where: { id: claims.lid },
            include: {
                identity: true,
                client: true,
                property: {
                    select: {
                        code: true,
                        propertyType: true,
                        city: { select: { name: true } },
                    },
                },
            },
        });
        if (!lead)
            throw new common_1.NotFoundException('Lead no encontrado');
        return lead;
    }
    leadPhone(lead) {
        return lead.identity.kind === client_1.IdentityKind.PHONE
            ? lead.identity.externalId
            : lead.client?.phone || lead.phone || null;
    }
    async saveLeadData(claims, input) {
        const quote = await this.evidence(claims, input.evidenceMessageId);
        const lead = await this.loadLead(claims);
        const email = input.email?.trim().toLowerCase();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            return {
                ok: false,
                error: 'correo_invalido',
                nota: 'El correo no parece válido; pídelo de nuevo con amabilidad.',
            };
        }
        const givenPhone = input.phone?.trim() ? (0, phone_1.toE164)(input.phone) : null;
        if (input.phone?.trim() && !givenPhone) {
            return {
                ok: false,
                error: 'telefono_invalido',
                nota: 'El número no parece válido. Pídelo de nuevo con amabilidad, por ejemplo 09XXXXXXXX.',
            };
        }
        const { profile, changed } = (0, client_profile_1.mergeProfile)(lead.profile, input.interestFacts ?? []);
        const newHash = (0, client_profile_1.profileHash)(profile);
        const profileChanged = changed.length > 0 && newHash !== lead.profileHash;
        let preferences = null;
        if (input.contactRestriction?.text) {
            preferences = (0, client_profile_1.mergePreferences)(lead.client?.contactPreferences ?? lead.contactPreferences, (0, client_profile_1.sanitizePreferences)(input.contactRestriction.preferences));
        }
        const firstName = input.firstName?.trim() || lead.firstName || null;
        const lastName = input.lastName?.trim() || lead.lastName || null;
        const leadData = {
            ...(input.firstName ? { firstName } : {}),
            ...(givenPhone && givenPhone !== lead.phone ? { phone: givenPhone } : {}),
            ...(input.lastName ? { lastName } : {}),
            ...(email ? { email } : {}),
            ...(profileChanged
                ? { profile: profile, profileHash: newHash }
                : {}),
            ...(preferences
                ? { contactPreferences: preferences }
                : {}),
            ...(profileChanged &&
                (lead.stage === client_1.LeadStage.NUEVO || lead.stage === client_1.LeadStage.CONTACTADO)
                ? { stage: client_1.LeadStage.INTERESADO }
                : {}),
        };
        const knownPhone = this.leadPhone(lead);
        const phone = knownPhone ?? givenPhone;
        const newPhone = !knownPhone && !!givenPhone;
        let clientId = lead.clientId;
        const needsClientWrite = profileChanged ||
            !!preferences ||
            !!email ||
            !!input.firstName ||
            !!input.lastName ||
            newPhone;
        const existingByPhone = !clientId && newPhone && firstName
            ? await this.prisma.client.findFirst({ where: { phone: givenPhone } })
            : null;
        if (existingByPhone) {
            clientId = existingByPhone.id;
            leadData.client = { connect: { id: existingByPhone.id } };
            await this.prisma.contactIdentity.update({
                where: { id: lead.identityId },
                data: { clientId: existingByPhone.id },
            });
            await this.core.addEvent(lead.id, 'cliente_vinculado', { clientId: existingByPhone.id, por: 'telefono' }, 'bot');
        }
        else if (!clientId && firstName && phone && needsClientWrite) {
            const client = await this.prisma.client.create({
                data: {
                    firstName,
                    lastName: lastName ?? '',
                    phone,
                    email: email ?? null,
                    interestDescription: profileChanged
                        ? (0, client_profile_1.upsertAssistantBlock)(null, profile)
                        : null,
                    notes: preferences
                        ? (0, client_profile_1.appendAssistantNote)(null, input.contactRestriction.text, quote)
                        : null,
                    contactPreferences: preferences ?? undefined,
                    userId: lead.assignedUserId,
                },
            });
            clientId = client.id;
            leadData.client = { connect: { id: client.id } };
            await this.prisma.contactIdentity.update({
                where: { id: lead.identityId },
                data: { clientId: client.id },
            });
            await this.core.addEvent(lead.id, 'cliente_creado', { clientId: client.id }, 'bot');
        }
        else if (clientId && needsClientWrite) {
            const client = lead.client;
            await this.prisma.client.update({
                where: { id: clientId },
                data: {
                    ...(profileChanged
                        ? {
                            interestDescription: (0, client_profile_1.upsertAssistantBlock)(client.interestDescription, profile),
                        }
                        : {}),
                    ...(preferences
                        ? {
                            notes: (0, client_profile_1.appendAssistantNote)(client.notes, input.contactRestriction.text, quote),
                            contactPreferences: preferences,
                        }
                        : {}),
                    ...(email && !client.email ? { email } : {}),
                    ...(firstName &&
                        input.firstName &&
                        (!client.firstName || client.firstName === phone)
                        ? { firstName }
                        : {}),
                    ...(lastName && input.lastName && !client.lastName
                        ? { lastName }
                        : {}),
                },
            });
        }
        await this.prisma.lead.update({ where: { id: lead.id }, data: leadData });
        if (leadData.stage && leadData.stage !== lead.stage) {
            await this.core.notifyStageChange(lead, lead.stage, leadData.stage, null, 'lo detectó el asistente');
        }
        if (changed.length || preferences || input.firstName || email || newPhone) {
            await this.core.addEvent(lead.id, 'dato_capturado', {
                campos: [
                    ...changed,
                    ...(preferences ? ['restriccion_contacto'] : []),
                    ...(input.firstName ? ['nombre'] : []),
                    ...(email ? ['correo'] : []),
                    ...(newPhone ? ['telefono_whatsapp'] : []),
                ],
                evidencia: input.evidenceMessageId,
            }, 'bot');
        }
        if (profileChanged && clientId)
            await this.recommendations.enqueueClient(clientId);
        const savedPhone = phone;
        return {
            ok: true,
            guardado: {
                nombre: firstName,
                apellido: lastName,
                correo: email ?? lead.email ?? null,
                telefono_whatsapp: savedPhone,
                perfil: (0, client_profile_1.renderProfile)(profile),
            },
            faltan: [
                !firstName ? 'nombre' : null,
                !savedPhone ? 'telefono_whatsapp' : null,
            ].filter(Boolean),
        };
    }
    async bookingCheck(claims) {
        const lead = await this.loadLead(claims);
        const settings = await this.prisma.leadCaptureSettings.findFirst();
        const phone = this.leadPhone(lead);
        const firstName = lead.firstName ?? lead.client?.firstName ?? null;
        return {
            listo: !!firstName && !!phone,
            faltan: [
                !firstName ? 'nombre' : null,
                !phone ? 'telefono_whatsapp' : null,
            ].filter(Boolean),
            cliente: {
                nombre: [firstName, lead.lastName ?? lead.client?.lastName]
                    .filter(Boolean)
                    .join(' ') || null,
                telefono: phone,
                correo: lead.email ?? lead.client?.email ?? null,
            },
            propiedad_interes: lead.property?.code ?? null,
            reglas_agenda: {
                horario_visitas: settings?.visitHours ?? null,
                duracion_min: settings?.visitDurationMin ?? 40,
                margen_min: settings?.visitMarginMin ?? 40,
                anticipacion_min_horas: settings?.minNoticeHours ?? 2,
                max_visitas_dia: settings?.maxVisitsPerDay ?? null,
                dias_no_laborables: (settings?.nonWorkingDays ?? []).map((d) => d.toISOString().slice(0, 10)),
                restricciones_cliente: lead.client?.contactPreferences ?? lead.contactPreferences ?? null,
            },
        };
    }
    async registerAppointment(claims, input) {
        const lead = await this.loadLead(claims);
        const property = input.propertyCode
            ? await this.prisma.property.findFirst({
                where: {
                    code: { equals: input.propertyCode, mode: 'insensitive' },
                    deletedAt: null,
                },
                select: { id: true, code: true },
            })
            : null;
        const startsAt = new Date(input.startsAt);
        const endsAt = new Date(input.endsAt);
        if (!(startsAt < endsAt))
            throw new common_1.BadRequestException('Rango de cita inválido');
        const base = {
            leadId: lead.id,
            clientId: lead.clientId,
            propertyId: property?.id ?? lead.propertyId,
            startsAt,
            endsAt,
            status: client_1.AppointmentStatus.AGENDADA,
            createdBy: 'bot',
            assignedUserId: lead.assignedUserId,
        };
        const googleEventId = input.googleEventId || null;
        const previous = googleEventId
            ? await this.prisma.appointment.findUnique({
                where: { googleEventId },
                select: { startsAt: true },
            })
            : null;
        const moved = !!previous && previous.startsAt.getTime() !== startsAt.getTime();
        const appointment = !googleEventId
            ? await this.prisma.appointment.create({
                data: { ...base, googleSyncPending: true },
            })
            : await this.prisma.appointment.upsert({
                where: { googleEventId },
                create: { ...base, googleEventId },
                update: {
                    startsAt,
                    endsAt,
                    ...(moved
                        ? {
                            reminder24hSent: false,
                            reminder2hSent: false,
                            reminder24hAt: null,
                            reminder2hAt: null,
                            reminderError: null,
                            confirmedAt: null,
                            rescheduleRequestedAt: null,
                            status: client_1.AppointmentStatus.AGENDADA,
                        }
                        : {}),
                },
            });
        await this.prisma.lead.update({
            where: { id: lead.id },
            data: {
                stage: client_1.LeadStage.CITA_AGENDADA,
                ...(property && !lead.propertyId ? { propertyId: property.id } : {}),
            },
        });
        await this.core.notifyStageChange(lead, lead.stage, client_1.LeadStage.CITA_AGENDADA, null, 'cita agendada por el asistente');
        await this.core.addEvent(lead.id, 'cita', { appointmentId: appointment.id, startsAt, propertyCode: property?.code }, 'bot');
        const who = [lead.firstName, lead.lastName].filter(Boolean).join(' ') ||
            lead.identity.externalId;
        const when = startsAt.toLocaleString('es-EC', {
            timeZone: 'America/Guayaquil',
            weekday: 'long',
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        });
        await this.core.notifyOwnerOrAdmins(lead.assignedUserId, 'Nueva cita agendada por el asistente', `${who} – ${property?.code ?? lead.property?.code ?? 'propiedad por confirmar'} – ${when}`, lead);
        if (appointment.assignedUserId && !appointment.assignedNoticeAt) {
            await this.advisorNotices
                ?.noticeAssigned(appointment.id)
                .catch(() => undefined);
        }
        return { ok: true, appointmentId: appointment.id };
    }
    async handoff(claims, reason, blocked) {
        const lead = await this.loadLead(claims);
        await this.prisma.$transaction([
            this.prisma.lead.update({
                where: { id: lead.id },
                data: { botPaused: true },
            }),
            this.prisma.conversation.update({
                where: { id: claims.cid },
                data: { botPaused: true },
            }),
        ]);
        if (blocked?.reason)
            reason = 'el asistente no pudo enviar su respuesta';
        await this.core.addEvent(lead.id, 'traspaso', {
            motivo: reason,
            ...(blocked?.reason ? { bloqueo: blocked.reason } : {}),
        }, 'bot');
        const prefs = (lead.client?.contactPreferences ??
            lead.contactPreferences);
        const warning = (0, client_profile_1.preferencesSummary)(prefs);
        const who = [
            lead.firstName ?? lead.client?.firstName,
            lead.lastName ?? lead.client?.lastName,
        ]
            .filter(Boolean)
            .join(' ') || 'Sin nombre';
        const phone = this.leadPhone(lead) ?? '—';
        const profile = lead.profile
            ? (0, client_profile_1.renderProfile)(lead.profile)
            : 'Sin intereses captados.';
        const note = [
            warning,
            `🤝 Traspaso del asistente — motivo: ${reason}`,
            blocked?.reason ? `⛔ ${blocked.reason}` : null,
            blocked?.reply
                ? `El asistente quería responder: «${blocked.reply}»`
                : null,
            `Cliente: ${who} · ${phone} · ref ${lead.refCode}`,
            `Interés: ${profile}`,
            lead.property
                ? `Propiedad: ${lead.property.code} (${property_labels_1.TYPE_LABEL[lead.property.propertyType]}${lead.property.city ? `, ${lead.property.city.name}` : ''})`
                : null,
        ]
            .filter(Boolean)
            .join('\n');
        await this.core.notifyOwnerOrAdmins(lead.assignedUserId, blocked?.reason
            ? 'El asistente pasó la conversación a un asesor'
            : 'Cliente pide hablar con un asesor', `${who} (${phone}): ${blocked?.reason ?? reason}${warning ? ` · ${warning}` : ''}`, lead);
        return { ok: true, nota_interna: note };
    }
    async setAlertsPreference(claims, input) {
        const quote = await this.evidence(claims, input.evidenceMessageId);
        const lead = await this.loadLead(claims);
        if (!lead.clientId) {
            return {
                ok: false,
                faltan: [
                    !lead.firstName ? 'nombre' : null,
                    !this.leadPhone(lead) ? 'telefono_whatsapp' : null,
                ].filter(Boolean),
                nota: 'Primero guarda el nombre (y el WhatsApp, en el campo phone, si escribe por Messenger/Instagram) con guardar_datos_cliente.',
            };
        }
        await this.prisma.client.update({
            where: { id: lead.clientId },
            data: {
                alertsPreference: input.preference,
                alertsPreferenceAt: new Date(),
                alertsPreferenceSource: 'bot',
                alertsPreferenceEvidence: {
                    message_id: input.evidenceMessageId,
                    text: quote.slice(0, 300),
                },
            },
        });
        await this.core.addEvent(lead.id, 'aviso', { preferencia: input.preference, criterio: input.criteria ?? null }, 'bot');
        return { ok: true, preferencia: input.preference };
    }
};
exports.AgentToolsService = AgentToolsService;
exports.AgentToolsService = AgentToolsService = AgentToolsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(4, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        files_service_1.FilesService,
        recommendations_queue_service_1.RecommendationsQueueService,
        capture_core_service_1.CaptureCoreService,
        appointment_advisor_notices_service_1.AppointmentAdvisorNoticesService])
], AgentToolsService);
//# sourceMappingURL=agent-tools.service.js.map