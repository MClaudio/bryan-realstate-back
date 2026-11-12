import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  AlertsPreference,
  AppointmentStatus,
  IdentityKind,
  LeadStage,
  MessageDirection,
  Prisma,
  PropertyType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FilesService } from '../files/files.service';
import { RecommendationsQueueService } from '../recommendations/recommendations-queue.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { OFFERABLE_PROPERTY } from '../lead-capture/keyword-matcher.service';
import { normalizeText } from '../recommendations/text-utils';
import type { ConversationClaims } from './conversation-token';
import {
  appendAssistantNote,
  ClientProfile,
  ContactPreferences,
  InterestFact,
  mergePreferences,
  mergeProfile,
  preferencesSummary,
  profileHash,
  renderProfile,
  sanitizePreferences,
  upsertAssistantBlock,
} from './client-profile';

const TYPE_LABEL: Record<PropertyType, string> = {
  Casa: 'Casa',
  Terreno: 'Terreno',
  Casa_y_terreno: 'Casa y terreno',
  Departamento: 'Departamento',
  Finca: 'Finca',
  Lote: 'Lote',
};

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
} satisfies Prisma.PropertySelect;

type PublicProperty = Prisma.PropertyGetPayload<{ select: typeof PUBLIC_PROPERTY_SELECT }>;

/** Lo único que el LLM ve de una propiedad: sin comisión, precio mínimo/máximo, dueño ni notas internas. */
const toPublic = (p: PublicProperty) => ({
  codigo: p.code,
  tipo: TYPE_LABEL[p.propertyType],
  canton: p.city?.name ?? null,
  sector: p.referenceSector ?? null,
  area_terreno_m2: Number(p.landArea) || null,
  area_construccion_m2: Number(p.constructionArea) || null,
  precio_usd: Number(p.price),
  servicios_basicos: p.hasBasicServices ? (Array.isArray(p.basicServices) ? p.basicServices : []) : [],
  topografia: p.topography,
  zona: p.zone,
  minutos_al_centro: p.cityTime ?? null,
  descripcion: p.publicShortDescription ?? null,
});

const parseType = (raw?: string | null): PropertyType | null => {
  const t = normalizeText(raw ?? '');
  if (!t) return null;
  if (t.includes('casa') && t.includes('terreno')) return PropertyType.Casa_y_terreno;
  if (t.includes('depart')) return PropertyType.Departamento;
  if (t.includes('finca') || t.includes('quinta')) return PropertyType.Finca;
  if (t.includes('lote')) return PropertyType.Lote;
  if (t.includes('terreno')) return PropertyType.Terreno;
  if (t.includes('casa')) return PropertyType.Casa;
  return null;
};

export interface SaveLeadDataInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  evidenceMessageId: string;
  interestFacts?: InterestFact[];
  contactRestriction?: { text: string; preferences?: ContactPreferences };
}

@Injectable()
export class AgentToolsService {
  private readonly logger = new Logger(AgentToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly recommendations: RecommendationsQueueService,
    private readonly core: CaptureCoreService,
  ) {}

  // ── Propiedades (solo lectura, solo ofertables, solo campos públicos) ──────────────────────

  async searchProperties(input: {
    tipo?: string;
    canton?: string;
    precioMax?: number;
    precioMin?: number;
  }) {
    const type = parseType(input.tipo);
    const where: Prisma.PropertyWhereInput = {
      ...OFFERABLE_PROPERTY,
      ...(type ? { propertyType: type } : {}),
      ...(input.canton
        ? { city: { name: { contains: input.canton.trim(), mode: 'insensitive' } } }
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
    return {
      total: rows.length,
      propiedades: rows.map(toPublic),
      nota: rows.length
        ? 'Usa solo estos datos. Si falta un dato, di que no lo tienes confirmado.'
        : 'No hay propiedades disponibles con esos filtros. No inventes alternativas.',
    };
  }

  async propertyDetail(code: string) {
    const property = await this.prisma.property.findFirst({
      where: { ...OFFERABLE_PROPERTY, code: { equals: code.trim(), mode: 'insensitive' } },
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
      return { encontrada: false, nota: `No hay una propiedad disponible con el código ${code}.` };
    }
    const fotos: string[] = [];
    for (const pf of property.files) {
      try {
        const { url } = await this.files.getPublicUrl(pf.file);
        if (url && /^https?:\/\//.test(url)) fotos.push(url);
      } catch {
        /* una foto que falla no bloquea la ficha */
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

  // ── Empresa (Configuration + company_faq; nada más) ─────────────────────────────────────

  async companyInfo(topic?: string) {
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

  // ── Datos del cliente (intereses → interestDescription, restricciones → notes) ─────────

  /** Verifica que el dato venga de un mensaje REAL del cliente en este lead. */
  private async evidence(claims: ConversationClaims, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { content: true, direction: true, conversation: { select: { leadId: true } } },
    });
    if (
      !message ||
      message.direction !== MessageDirection.IN ||
      message.conversation.leadId !== claims.lid
    ) {
      throw new BadRequestException(
        'evidenceMessageId no corresponde a un mensaje del cliente en esta conversación.',
      );
    }
    return message.content ?? '';
  }

  private async loadLead(claims: ConversationClaims) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: claims.lid },
      include: { identity: true, client: true, property: { select: { code: true, propertyType: true, city: { select: { name: true } } } } },
    });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    return lead;
  }

  async saveLeadData(claims: ConversationClaims, input: SaveLeadDataInput) {
    const quote = await this.evidence(claims, input.evidenceMessageId);
    const lead = await this.loadLead(claims);

    const email = input.email?.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return { ok: false, error: 'correo_invalido', nota: 'El correo no parece válido; pídelo de nuevo con amabilidad.' };
    }

    const { profile, changed } = mergeProfile(lead.profile as ClientProfile | null, input.interestFacts ?? []);
    const newHash = profileHash(profile);
    const profileChanged = changed.length > 0 && newHash !== lead.profileHash;

    let preferences: ContactPreferences | null = null;
    if (input.contactRestriction?.text) {
      preferences = mergePreferences(
        lead.client?.contactPreferences ?? lead.contactPreferences,
        sanitizePreferences(input.contactRestriction.preferences),
      );
    }

    const firstName = input.firstName?.trim() || lead.firstName || null;
    const lastName = input.lastName?.trim() || lead.lastName || null;

    const leadData: Prisma.LeadUpdateInput = {
      ...(input.firstName ? { firstName } : {}),
      ...(input.lastName ? { lastName } : {}),
      ...(email ? { email } : {}),
      ...(profileChanged ? { profile: profile as Prisma.InputJsonValue, profileHash: newHash } : {}),
      ...(preferences ? { contactPreferences: preferences as Prisma.InputJsonValue } : {}),
      ...(profileChanged &&
      (lead.stage === LeadStage.NUEVO || lead.stage === LeadStage.CONTACTADO)
        ? { stage: LeadStage.INTERESADO }
        : {}),
    };

    // Client: se crea al tener nombre + teléfono; si ya existe, se actualiza.
    const phone = lead.identity.kind === IdentityKind.PHONE ? lead.identity.externalId : null;
    let clientId = lead.clientId;
    const needsClientWrite = profileChanged || !!preferences || !!email || !!input.firstName || !!input.lastName;

    if (!clientId && firstName && phone && needsClientWrite) {
      const client = await this.prisma.client.create({
        data: {
          firstName,
          lastName: lastName ?? '',
          phone,
          email: email ?? null,
          interestDescription: profileChanged ? upsertAssistantBlock(null, profile) : null,
          notes: preferences
            ? appendAssistantNote(null, input.contactRestriction!.text, quote)
            : null,
          contactPreferences: (preferences as Prisma.InputJsonValue) ?? undefined,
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
    } else if (clientId && needsClientWrite) {
      const client = lead.client!;
      await this.prisma.client.update({
        where: { id: clientId },
        data: {
          ...(profileChanged ? { interestDescription: upsertAssistantBlock(client.interestDescription, profile) } : {}),
          ...(preferences
            ? {
                notes: appendAssistantNote(client.notes, input.contactRestriction!.text, quote),
                contactPreferences: preferences as Prisma.InputJsonValue,
              }
            : {}),
          ...(email && !client.email ? { email } : {}),
          ...(firstName && input.firstName && (!client.firstName || client.firstName === phone) ? { firstName } : {}),
          ...(lastName && input.lastName && !client.lastName ? { lastName } : {}),
        },
      });
    }

    await this.prisma.lead.update({ where: { id: lead.id }, data: leadData });
    if (changed.length || preferences || input.firstName || email) {
      await this.core.addEvent(
        lead.id,
        'dato_capturado',
        {
          campos: [...changed, ...(preferences ? ['restriccion_contacto'] : []), ...(input.firstName ? ['nombre'] : []), ...(email ? ['correo'] : [])],
          evidencia: input.evidenceMessageId,
        },
        'bot',
      );
    }
    if (profileChanged && clientId) await this.recommendations.enqueueClient(clientId);

    return {
      ok: true,
      guardado: { nombre: firstName, apellido: lastName, correo: email ?? lead.email ?? null, perfil: renderProfile(profile) },
      faltan: [!firstName ? 'nombre' : null, !phone ? 'telefono_whatsapp' : null].filter(Boolean),
    };
  }

  // ── Citas ──────────────────────────────────────────────────────────────────────────────

  async bookingCheck(claims: ConversationClaims) {
    const lead = await this.loadLead(claims);
    const settings = await this.prisma.leadCaptureSettings.findFirst();
    const phone = lead.identity.kind === IdentityKind.PHONE ? lead.identity.externalId : null;
    const firstName = lead.firstName ?? lead.client?.firstName ?? null;
    return {
      listo: !!firstName && !!phone,
      faltan: [!firstName ? 'nombre' : null, !phone ? 'telefono_whatsapp' : null].filter(Boolean),
      cliente: {
        nombre: [firstName, lead.lastName ?? lead.client?.lastName].filter(Boolean).join(' ') || null,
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

  async registerAppointment(
    claims: ConversationClaims,
    input: { googleEventId: string; startsAt: string; endsAt: string; propertyCode?: string },
  ) {
    const lead = await this.loadLead(claims);
    const property = input.propertyCode
      ? await this.prisma.property.findFirst({
          where: { code: { equals: input.propertyCode, mode: 'insensitive' }, deletedAt: null },
          select: { id: true, code: true },
        })
      : null;
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (!(startsAt < endsAt)) throw new BadRequestException('Rango de cita inválido');

    // Si el mismo evento cambia de hora, los recordatorios se vuelven a programar.
    const previous = await this.prisma.appointment.findUnique({
      where: { googleEventId: input.googleEventId },
      select: { startsAt: true },
    });
    const moved = !!previous && previous.startsAt.getTime() !== startsAt.getTime();
    const appointment = await this.prisma.appointment.upsert({
      where: { googleEventId: input.googleEventId },
      create: {
        googleEventId: input.googleEventId,
        leadId: lead.id,
        clientId: lead.clientId,
        propertyId: property?.id ?? lead.propertyId,
        startsAt,
        endsAt,
        status: AppointmentStatus.AGENDADA,
        createdBy: 'bot',
      },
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
              status: AppointmentStatus.AGENDADA,
            }
          : {}),
      },
    });
    await this.prisma.lead.update({
      where: { id: lead.id },
      data: {
        stage: LeadStage.CITA_AGENDADA,
        ...(property && !lead.propertyId ? { propertyId: property.id } : {}),
      },
    });
    await this.core.addEvent(lead.id, 'cita', { appointmentId: appointment.id, startsAt, propertyCode: property?.code }, 'bot');
    const who = [lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.identity.externalId;
    const when = startsAt.toLocaleString('es-EC', { timeZone: 'America/Guayaquil', weekday: 'long', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    await this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      'Nueva cita agendada por el asistente',
      `${who} – ${property?.code ?? lead.property?.code ?? 'propiedad por confirmar'} – ${when}`,
      lead,
    );
    return { ok: true, appointmentId: appointment.id };
  }

  // ── Traspaso a un asesor ───────────────────────────────────────────────────────────────

  async handoff(claims: ConversationClaims, reason: string) {
    const lead = await this.loadLead(claims);
    await this.prisma.$transaction([
      this.prisma.lead.update({ where: { id: lead.id }, data: { botPaused: true } }),
      this.prisma.conversation.update({ where: { id: claims.cid }, data: { botPaused: true } }),
    ]);
    await this.core.addEvent(lead.id, 'traspaso', { motivo: reason }, 'bot');

    const prefs = (lead.client?.contactPreferences ?? lead.contactPreferences) as ContactPreferences | null;
    const warning = preferencesSummary(prefs);
    const who = [lead.firstName ?? lead.client?.firstName, lead.lastName ?? lead.client?.lastName].filter(Boolean).join(' ') || 'Sin nombre';
    const phone = lead.identity.kind === IdentityKind.PHONE ? lead.identity.externalId : '—';
    const profile = lead.profile ? renderProfile(lead.profile as ClientProfile) : 'Sin intereses captados.';
    const note = [
      warning,
      `🤝 Traspaso del asistente — motivo: ${reason}`,
      `Cliente: ${who} · ${phone} · ref ${lead.refCode}`,
      `Interés: ${profile}`,
      lead.property ? `Propiedad: ${lead.property.code} (${TYPE_LABEL[lead.property.propertyType]}${lead.property.city ? `, ${lead.property.city.name}` : ''})` : null,
    ]
      .filter(Boolean)
      .join('\n');

    await this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      'Cliente pide hablar con un asesor',
      `${who} (${phone}): ${reason}${warning ? ` · ${warning}` : ''}`,
      lead,
    );
    return { ok: true, nota_interna: note };
  }

  // ── Avisos de nuevas propiedades (preferencia del cliente) ──────────────────────────────

  async setAlertsPreference(
    claims: ConversationClaims,
    input: { preference: 'REQUESTED' | 'OPTED_OUT'; evidenceMessageId: string; criteria?: string },
  ) {
    const quote = await this.evidence(claims, input.evidenceMessageId);
    const lead = await this.loadLead(claims);
    if (!lead.clientId) {
      return {
        ok: false,
        faltan: [!lead.firstName ? 'nombre' : null, lead.identity.kind !== IdentityKind.PHONE ? 'telefono_whatsapp' : null].filter(Boolean),
        nota: 'Primero guarda el nombre (y el WhatsApp si escribe por Messenger/Instagram) con guardar_datos_cliente.',
      };
    }
    await this.prisma.client.update({
      where: { id: lead.clientId },
      data: {
        alertsPreference: input.preference as AlertsPreference,
        alertsPreferenceAt: new Date(),
        alertsPreferenceSource: 'bot',
        alertsPreferenceEvidence: { message_id: input.evidenceMessageId, text: quote.slice(0, 300) },
      },
    });
    await this.core.addEvent(lead.id, 'aviso', { preferencia: input.preference, criterio: input.criteria ?? null }, 'bot');
    return { ok: true, preferencia: input.preference };
  }
}
