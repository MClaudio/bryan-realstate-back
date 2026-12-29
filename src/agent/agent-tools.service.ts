import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AlertsPreference,
  AppointmentStatus,
  IdentityKind,
  LeadChannel,
  LeadStage,
  MessageDirection,
  MessageSender,
  Prisma,
  PropertyStatus,
  PropertyType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RecommendationsQueueService } from '../recommendations/recommendations-queue.service';
import {
  CaptureCoreService,
  type HoldReason,
} from '../lead-capture/capture-core.service';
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
import { placeTokens, searchByPlace } from './place-search';
import { TYPE_LABEL } from './property-labels';
import { propertyVideoUrl } from './property-video';
import { AppointmentAdvisorNoticesService } from '../outreach/appointment-advisor-notices.service';
import { leadPhone, toE164 } from '../lead-capture/utils/phone';
import { nextAllowedSlot } from '../property-alerts/alert-schedule';
import { spokenDay } from './spoken-when';
import {
  captionOf,
  collapseBotPhotos,
  documentsOf,
  imagesOf,
  messageTextForAgent,
} from '../lead-capture/message-images';
import {
  HandoffNoteAiService,
  TranscriptLine,
} from '../ai/handoff-note-ai.service';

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

type PublicProperty = Prisma.PropertyGetPayload<{
  select: typeof PUBLIC_PROPERTY_SELECT;
}>;

/** Lo único que el LLM ve de una propiedad: sin comisión, precio mínimo/máximo, dueño ni notas internas. */
const toPublic = (p: PublicProperty) => ({
  codigo: p.code,
  tipo: TYPE_LABEL[p.propertyType],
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

/** Vendidas o en negociación. No exige que sean públicas: al venderse se suelen ocultar. */
const UNAVAILABLE_PROPERTY: Prisma.PropertyWhereInput = {
  deletedAt: null,
  botEnabled: true,
  status: { in: [PropertyStatus.Vendido, PropertyStatus.Negociacion] },
};

/** Lo que el LLM ve de una que ya no está a la venta: sin precio, descripción ni ubicación. */
const toUnavailable = (
  p: Pick<
    PublicProperty,
    'code' | 'propertyType' | 'referenceSector' | 'city'
  > & { status: PropertyStatus },
) => ({
  estado: p.status === PropertyStatus.Vendido ? 'vendida' : 'en_negociacion',
  codigo: p.code,
  tipo: TYPE_LABEL[p.propertyType],
  canton: p.city?.name ?? null,
  sector: p.referenceSector ?? null,
});

const MAX_RESULTS = 5;
/** Hasta cuántos días adelante se puede acordar un seguimiento. */
const MAX_FOLLOWUP_DAYS = 60;

/** Con coma decimal, como se escribe en Ecuador ("9,5%"). */
const percentLabel = (value: Prisma.Decimal | number | null): string | null =>
  value === null ? null : `${String(Number(value)).replace('.', ',')}%`;

const searchOrder = (
  orden?: 'precio',
): Prisma.PropertyOrderByWithRelationInput[] =>
  orden === 'precio'
    ? [{ price: 'asc' }]
    : [{ isFeatured: 'desc' }, { createdAt: 'desc' }];

/** Qué hacer con lo encontrado: se presenta de una vez, sin preguntar antes "¿se refiere a…?". */
const presentDirectly = (total: number): string =>
  total === 1
    ? 'Es la única en venta: da su información directamente, sin preguntar si se refiere a ella.'
    : 'Hay varias en venta: da la información de todas las de "propiedades" directamente, en una línea cada una (sector, área y precio), y pregunta cuál le interesa.';

/** Mensajes recientes con los que se redacta el resumen del traspaso. */
const SUMMARY_MESSAGES = 14;

export interface PropertySearchResult {
  total: number;
  mostradas: number;
  propiedades: ReturnType<typeof toPublic>[];
  /** Solo al buscar por un lugar. */
  no_disponibles?: ReturnType<typeof toUnavailable>[];
  nota: string;
}

/** Tipos que el cliente suele llamar igual (solo para preferir dentro de un lugar). */
const SIMILAR_TYPES: Record<PropertyType, PropertyType[]> = {
  Casa: [PropertyType.Casa, PropertyType.Casa_y_terreno],
  Casa_y_terreno: [PropertyType.Casa_y_terreno, PropertyType.Casa],
  Terreno: [PropertyType.Terreno, PropertyType.Lote],
  Lote: [PropertyType.Lote, PropertyType.Terreno],
  Departamento: [PropertyType.Departamento],
  Finca: [PropertyType.Finca],
};

const parseType = (raw?: string | null): PropertyType | null => {
  const t = normalizeText(raw ?? '');
  if (!t) return null;
  if (t.includes('casa') && t.includes('terreno'))
    return PropertyType.Casa_y_terreno;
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
  /** WhatsApp dado por el cliente cuando escribe por Messenger/Instagram. */
  phone?: string;
  evidenceMessageId: string;
  interestFacts?: InterestFact[];
  contactRestriction?: { text: string; preferences?: ContactPreferences };
}

import { describeWeeklyHours, DEFAULT_VISIT_HOURS, ECUADOR_OFFSET_MINUTES, ecuadorWallClock, type WeeklySchedule } from '../lead-capture/utils/schedule';

@Injectable()
export class AgentToolsService {
  private readonly logger = new Logger(AgentToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly recommendations: RecommendationsQueueService,
    private readonly core: CaptureCoreService,
    /** Opcional: en pruebas unitarias no se inyecta. */
    @Optional()
    private readonly advisorNotices?: AppointmentAdvisorNoticesService,
    @Optional()
    private readonly noteAi?: HandoffNoteAiService,
  ) {}

  // ── Propiedades (solo lectura, solo ofertables, solo campos públicos) ──────────────────────

  /**
   * La propiedad que el asistente le presentó al cliente pasa a ser su propiedad de interés (solo si el lead
   * todavía no tiene una). El historial que recibe el agente en cada turno es solo texto, sin los resultados de
   * las herramientas: sin esto, al agendar en un turno posterior ya no sabe el código y la cita queda
   * "por confirmar".
   */
  private async rememberInterest(
    claims: ConversationClaims,
    property: { id: string; code: string },
    por: string,
  ) {
    const { count } = await this.prisma.lead.updateMany({
      // Si la que le interesaba ya se vendió, la nueva la reemplaza.
      where: {
        id: claims.lid,
        OR: [{ propertyId: null }, { property: { status: PropertyStatus.Vendido } }],
      },
      data: { propertyId: property.id },
    });
    if (count)
      await this.core.addEvent(
        claims.lid,
        'propiedad_interes',
        { codigo: property.code, por },
        'bot',
      );
  }

  async searchProperties(
    input: {
      tipo?: string;
      canton?: string;
      /** Lugar que nombró el cliente: también encuentra las vendidas o en negociación. */
      sector?: string;
      precioMax?: number;
      precioMin?: number;
      /** "precio": de la más económica a la más cara. */
      orden?: 'precio';
    },
    claims?: ConversationClaims,
  ): Promise<PropertySearchResult> {
    let canton = input.canton?.trim() || '';
    let cities: string[] | null = null;
    if (input.sector?.trim()) {
      cities = await this.cityNames();
      const tokens = placeTokens(input.sector, cities);
      if (tokens.length)
        return this.searchByPlaceName(tokens, { ...input, canton }, claims);
      // Solo nombró el cantón: es una búsqueda normal.
      const said = normalizeText(input.sector);
      canton ||= cities.find((c) => said.includes(normalizeText(c))) ?? '';
    }

    const type = parseType(input.tipo);
    const where: Prisma.PropertyWhereInput = {
      ...OFFERABLE_PROPERTY,
      ...(type ? { propertyType: type } : {}),
      ...(canton
        ? { city: { name: { contains: canton, mode: 'insensitive' } } }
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
    const [rows, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        select: PUBLIC_PROPERTY_SELECT,
        orderBy: searchOrder(input.orden),
        take: MAX_RESULTS,
      }),
      this.prisma.property.count({ where }),
    ]);
    if (!total && canton) {
      // El modelo pudo poner el sector en "canton" ("Bullcay").
      const tokens = placeTokens(canton, cities ?? (await this.cityNames()));
      if (tokens.length)
        return this.searchByPlaceName(tokens, { ...input, canton: '' }, claims);
    }
    // Una sola opción: es la que el asistente le va a presentar. Con varias no se adivina.
    if (claims && total === 1 && rows.length === 1)
      await this.rememberInterest(claims, rows[0], 'busqueda');
    return {
      total,
      mostradas: rows.length,
      propiedades: rows.map(toPublic),
      nota: !total
        ? 'No hay propiedades disponibles con esos filtros. No inventes alternativas.'
        : `${presentDirectly(total)} ` +
          (total > rows.length
          ? 'Usa solo estos datos. Hay más propiedades que no se muestran: si el cliente nombró un sector o una referencia, vuelve a buscar con "sector" antes de responder; que no esté en esta lista no significa que no exista.'
          : 'Usa solo estos datos. Si el cliente nombró un sector o una referencia que no está aquí, vuelve a buscar con "sector" antes de responder.'),
    };
  }

  private async cityNames(): Promise<string[]> {
    const cities = await this.prisma.city.findMany({ select: { name: true } });
    return cities.map((c) => c.name);
  }

  /**
   * Propiedades del lugar que nombró el cliente. Tipo, cantón y precio son preferencias: si ninguna los cumple se
   * devuelven igual y la nota lo dice, para no negar una propiedad que sí existe.
   */
  private async searchByPlaceName(
    tokens: string[],
    input: {
      tipo?: string;
      canton?: string;
      precioMax?: number;
      precioMin?: number;
      orden?: 'precio';
    },
    claims?: ConversationClaims,
  ): Promise<PropertySearchResult> {
    const rows = await this.prisma.property.findMany({
      where: { OR: [OFFERABLE_PROPERTY, UNAVAILABLE_PROPERTY] },
      select: { ...PUBLIC_PROPERTY_SELECT, status: true },
      orderBy: searchOrder(input.orden),
    });
    let hits = searchByPlace(tokens, rows, (p) => ({
      sector: p.referenceSector,
      texts: [p.publicShortDescription, p.publicLongDescription],
    }));
    const partial = hits.some((h) => h.match === 'parcial');

    const relaxed: string[] = [];
    const prefer = (
      list: typeof hits,
      label: string,
      test: (p: (typeof rows)[number]) => boolean,
    ) => {
      const kept = list.filter((h) => test(h.row));
      if (kept.length || !list.length) return kept;
      relaxed.push(label);
      return list;
    };
    const type = parseType(input.tipo);
    if (type)
      hits = prefer(hits, 'tipo', (p) =>
        SIMILAR_TYPES[type].includes(p.propertyType),
      );
    const canton = normalizeText(input.canton ?? '');
    if (canton)
      hits = prefer(hits, 'cantón', (p) =>
        normalizeText(p.city?.name ?? '').includes(canton),
      );

    const isUnavailable = (p: (typeof rows)[number]) =>
      p.status === PropertyStatus.Vendido ||
      p.status === PropertyStatus.Negociacion;
    const unavailable = hits.filter((h) => isUnavailable(h.row));
    let available = hits.filter((h) => !isUnavailable(h.row));
    const { precioMax, precioMin } = input;
    if (precioMax || precioMin)
      available = prefer(
        available,
        'presupuesto',
        (p) =>
          (!precioMax || Number(p.price) <= precioMax) &&
          (!precioMin || Number(p.price) >= precioMin),
      );

    // La búsqueda por lugar pone primero las del sector: se vuelve a ordenar.
    if (input.orden === 'precio')
      available = [...available].sort(
        (a, b) => Number(a.row.price) - Number(b.row.price),
      );

    // Es la única que el asistente va a presentar. Una que ya no está a la venta nunca queda como interés.
    if (
      claims &&
      available.length === 1 &&
      !partial &&
      !relaxed.length
    )
      await this.rememberInterest(claims, available[0].row, 'busqueda');

    const nota = hits.length
      ? [
          'Usa solo estos datos.',
          partial
            ? 'El lugar coincide solo en parte: confírmalo con el cliente ("¿Sería la propiedad en [sector]?") antes de dar datos.'
            : available.length
              ? presentDirectly(available.length)
              : null,
          relaxed.length
            ? `Ninguna de ese lugar cumple lo que pidió en: ${relaxed.join(', ')}. No digas que lo cumple.`
            : null,
          !unavailable.length
            ? null
            : available.length
              ? 'Habla solo de las que están en venta. Las de "no_disponibles" ya no lo están: menciónalas únicamente si pregunta por una de ellas en concreto (según su estado: vendida o en_negociacion), sin precio. No agendes visitas a esas.'
              : `Ninguna de ese lugar está en venta: ${partial ? '' : 'dilo directamente, sin preguntar si se refiere a ella, '}según su estado (vendida o en_negociacion), sin precio, y ofrécele buscar otra parecida. No agendes visitas a esas.`,
          available.length > MAX_RESULTS || unavailable.length > MAX_RESULTS
            ? 'Hay más en ese lugar que no se muestran: pregunta un detalle para ubicarla.'
            : null,
        ]
          .filter(Boolean)
          .join(' ')
      : 'Ninguna propiedad coincide con ese lugar. Si pregunta por una propiedad concreta, no digas que no existe, que no la tienes ni que no la vendemos: pídele UNA vez la publicación o una referencia más exacta; si ya se la pediste, usa pasar_a_vendedor con sinRespuesta = true y el motivo "no encuentro la propiedad: [lo que dijo]". Si solo busca comprar en esa zona, dile que por el momento no hay propiedades disponibles ahí y ofrécele avisarle o buscar en otro sector.';
    return {
      total: available.length,
      mostradas: Math.min(available.length, MAX_RESULTS),
      propiedades: available.slice(0, MAX_RESULTS).map((h) => toPublic(h.row)),
      no_disponibles: unavailable
        .slice(0, MAX_RESULTS)
        .map((h) => toUnavailable(h.row)),
      nota,
    };
  }

  async propertyDetail(code: string, claims?: ConversationClaims) {
    const property = await this.prisma.property.findFirst({
      where: {
        ...OFFERABLE_PROPERTY,
        code: { equals: code.trim(), mode: 'insensitive' },
      },
      select: {
        ...PUBLIC_PROPERTY_SELECT,
        facebookUrl: true,
        tiktokUrl: true,
        _count: { select: { files: { where: { fileType: 'image' } } } },
      },
    });
    if (!property) {
      const unavailable = await this.unavailableProperty(code);
      if (unavailable) return unavailable;
      return {
        encontrada: false,
        nota: `No hay una propiedad disponible con el código ${code}.`,
      };
    }
    if (claims) await this.rememberInterest(claims, property, 'detalle');
    return {
      encontrada: true,
      estado: 'disponible',
      ...toPublic(property),
      descripcion_larga: property.publicLongDescription ?? null,
      ubicacion_maps: property.locationUrl || null,
      // El material lo envía enviar_multimedia (AgentMediaService): aquí solo se dice si hay.
      cantidad_fotos: property._count.files,
      tiene_video: !!propertyVideoUrl(property),
    };
  }

  /**
   * Vendida o en negociación: el agente puede decir que ya no está disponible (p. ej. el cliente compartió una
   * publicación antigua), pero no recibe precio, descripción ni ubicación, para que no la ofrezca.
   */
  private async unavailableProperty(code: string) {
    const p = await this.prisma.property.findFirst({
      where: {
        ...UNAVAILABLE_PROPERTY,
        code: { equals: code.trim(), mode: 'insensitive' },
      },
      select: {
        code: true,
        status: true,
        propertyType: true,
        referenceSector: true,
        city: { select: { name: true } },
      },
    });
    if (!p) return null;
    return {
      encontrada: true,
      ...toUnavailable(p),
      nota: 'Ya no está disponible: díselo al cliente, no agendes visitas a esta propiedad y ofrécele buscar otra parecida.',
    };
  }

  // ── Empresa (Configuration + company_faq + credit_institutions; nada más) ─────────────────────────────────────

  /**
   * Siempre devuelve TODA la información activa, sin filtrar por tema: el agente no sabe en qué tema se guardó cada
   * respuesta (pedía "comisión" y recibía una lista vacía, así que decía que lo confirmaba un asesor).
   */
  async companyInfo() {
    const [config, faq, institutions, settings] = await Promise.all([
      this.prisma.configuration.findFirst({
        select: {
          companyName: true,
          email: true,
          facebookProfile: true,
          instagramProfile: true,
          youtubeProfile: true,
          whatsappLink: true,
        },
      }),
      this.prisma.companyFaq.findMany({
        where: { isActive: true },
        orderBy: [{ topic: 'asc' }, { sortOrder: 'asc' }],
        select: { topic: true, question: true, answer: true },
      }),
      this.prisma.creditInstitution.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          name: true,
          interestRate: true,
          financingPercent: true,
          conditions: true,
        },
      }),
      this.prisma.leadCaptureSettings.findFirst({
        select: {
          officeAddress: true,
          officeMapsUrl: true,
          officeHours: true,
          visitHours: true,
          nonWorkingDays: true,
        },
      }),
    ]);
    const today = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
    return {
      empresa: config ?? null,
      oficina: {
        direccion: settings?.officeAddress ?? null,
        ubicacion_maps: settings?.officeMapsUrl ?? null,
        horario_oficina: settings?.officeHours ?? null,
      },
      // La oficina y las visitas tienen horarios distintos: el de visitas sale de la agenda.
      horario_visitas: describeWeeklyHours(
        (settings?.visitHours as WeeklySchedule | null) ?? DEFAULT_VISIT_HOURS,
      ),
      dias_sin_atencion: (settings?.nonWorkingDays ?? [])
        .map((d) => d.toISOString().slice(0, 10))
        .filter((d) => d >= today)
        .sort(),
      preguntas_frecuentes: faq,
      instituciones_credito: institutions.map((i) => ({
        nombre: i.name,
        tasa_interes_anual: percentLabel(i.interestRate),
        // El capital propio lo calcula el sistema: el modelo no hace cuentas.
        financia_hasta: i.financingPercent
          ? `${percentLabel(i.financingPercent)} del valor que determine el perito en el avalúo`
          : null,
        capital_propio_desde: i.financingPercent
          ? percentLabel(100 - Number(i.financingPercent))
          : null,
        condiciones: i.conditions,
      })),
      nota: 'Solo puedes decir lo que aparece aquí sobre la empresa. Si no está, dilo y ofrece un asesor.',
    };
  }

  // ── Datos del cliente (intereses → interestDescription, restricciones → notes) ─────────

  /** Verifica que el dato venga de un mensaje REAL del cliente en este lead. */
  private async evidence(claims: ConversationClaims, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        content: true,
        direction: true,
        conversation: { select: { leadId: true } },
      },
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
    if (!lead) throw new NotFoundException('Lead no encontrado');
    return lead;
  }

  async saveLeadData(claims: ConversationClaims, input: SaveLeadDataInput) {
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
    // WhatsApp dado por Messenger/Instagram (en un chat de WhatsApp el teléfono ya es la identidad).
    const givenPhone = input.phone?.trim() ? toE164(input.phone) : null;
    if (input.phone?.trim() && !givenPhone) {
      return {
        ok: false,
        error: 'telefono_invalido',
        nota: 'El número no parece válido. Pídelo de nuevo con amabilidad, por ejemplo 09XXXXXXXX.',
      };
    }

    const { profile, changed } = mergeProfile(
      lead.profile as ClientProfile | null,
      input.interestFacts ?? [],
    );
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
      // El WhatsApp se guarda en el lead aunque todavía no haya nombre (el agente puede guardar nombre y
      // número en dos llamadas, incluso a la vez): así no se pierde y la agenda lo encuentra.
      ...(givenPhone && givenPhone !== lead.phone ? { phone: givenPhone } : {}),
      ...(input.lastName ? { lastName } : {}),
      ...(email ? { email } : {}),
      ...(profileChanged
        ? { profile: profile as Prisma.InputJsonValue, profileHash: newHash }
        : {}),
      ...(preferences
        ? { contactPreferences: preferences as Prisma.InputJsonValue }
        : {}),
      ...(profileChanged &&
      (lead.stage === LeadStage.NUEVO || lead.stage === LeadStage.CONTACTADO)
        ? { stage: LeadStage.INTERESADO }
        : {}),
    };

    // Client: se crea al tener nombre + teléfono; si ya existe, se actualiza.
    const knownPhone = leadPhone(lead);
    const phone = knownPhone ?? givenPhone;
    const newPhone = !knownPhone && !!givenPhone;
    let clientId = lead.clientId;
    const needsClientWrite =
      profileChanged ||
      !!preferences ||
      !!email ||
      !!input.firstName ||
      !!input.lastName ||
      newPhone;

    // Por Messenger/Instagram: si ya hay un cliente con ese WhatsApp, se vincula en lugar de duplicarlo.
    const existingByPhone =
      !clientId && newPhone && firstName
        ? await this.prisma.client.findFirst({ where: { phone: givenPhone! } })
        : null;
    if (existingByPhone) {
      clientId = existingByPhone.id;
      leadData.client = { connect: { id: existingByPhone.id } };
      await this.prisma.contactIdentity.update({
        where: { id: lead.identityId },
        data: { clientId: existingByPhone.id },
      });
      await this.core.addEvent(
        lead.id,
        'cliente_vinculado',
        { clientId: existingByPhone.id, por: 'telefono' },
        'bot',
      );
    } else if (!clientId && firstName && phone && needsClientWrite) {
      const client = await this.prisma.client.create({
        data: {
          firstName,
          lastName: lastName ?? '',
          phone,
          email: email ?? null,
          interestDescription: profileChanged
            ? upsertAssistantBlock(null, profile)
            : null,
          notes: preferences
            ? appendAssistantNote(null, input.contactRestriction!.text, quote)
            : null,
          contactPreferences:
            (preferences as Prisma.InputJsonValue) ?? undefined,
          userId: lead.assignedUserId,
        },
      });
      clientId = client.id;
      leadData.client = { connect: { id: client.id } };
      await this.prisma.contactIdentity.update({
        where: { id: lead.identityId },
        data: { clientId: client.id },
      });
      await this.core.addEvent(
        lead.id,
        'cliente_creado',
        { clientId: client.id },
        'bot',
      );
    } else if (clientId && needsClientWrite) {
      const client = lead.client!;
      await this.prisma.client.update({
        where: { id: clientId },
        data: {
          ...(profileChanged
            ? {
                interestDescription: upsertAssistantBlock(
                  client.interestDescription,
                  profile,
                ),
              }
            : {}),
          ...(preferences
            ? {
                notes: appendAssistantNote(
                  client.notes,
                  input.contactRestriction!.text,
                  quote,
                ),
                contactPreferences: preferences as Prisma.InputJsonValue,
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
      await this.core.notifyStageChange(
        lead,
        lead.stage,
        leadData.stage as LeadStage,
        null,
        'lo detectó el asistente',
      );
    }
    if (changed.length || preferences || input.firstName || email || newPhone) {
      await this.core.addEvent(
        lead.id,
        'dato_capturado',
        {
          campos: [
            ...changed,
            ...(preferences ? ['restriccion_contacto'] : []),
            ...(input.firstName ? ['nombre'] : []),
            ...(email ? ['correo'] : []),
            ...(newPhone ? ['telefono_whatsapp'] : []),
          ],
          evidencia: input.evidenceMessageId,
        },
        'bot',
      );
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
        perfil: renderProfile(profile),
      },
      faltan: [
        !firstName ? 'nombre' : null,
        !savedPhone ? 'telefono_whatsapp' : null,
      ].filter(Boolean),
    };
  }

  // ── Citas ──────────────────────────────────────────────────────────────────────────────

  async bookingCheck(claims: ConversationClaims) {
    const lead = await this.loadLead(claims);
    const settings = await this.prisma.leadCaptureSettings.findFirst();
    const phone = leadPhone(lead);
    const firstName = lead.firstName ?? lead.client?.firstName ?? null;
    return {
      listo: !!firstName && !!phone,
      faltan: [
        !firstName ? 'nombre' : null,
        !phone ? 'telefono_whatsapp' : null,
      ].filter(Boolean),
      cliente: {
        nombre:
          [firstName, lead.lastName ?? lead.client?.lastName]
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
        dias_no_laborables: (settings?.nonWorkingDays ?? []).map((d) =>
          d.toISOString().slice(0, 10),
        ),
        restricciones_cliente:
          lead.client?.contactPreferences ?? lead.contactPreferences ?? null,
      },
    };
  }

  async registerAppointment(
    claims: ConversationClaims,
    /** Sin googleEventId: Google no respondió; la cita queda pendiente de sincronizar (AppointmentGoogleSyncService). */
    input: {
      googleEventId?: string | null;
      startsAt: string;
      endsAt: string;
      propertyCode?: string;
    },
  ) {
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
    // Canal por el que se agendó: define por qué línea de WhatsApp sale el recordatorio.
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: claims.cid },
      select: { channel: true },
    });
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (!(startsAt < endsAt))
      throw new BadRequestException('Rango de cita inválido');

    const base = {
      leadId: lead.id,
      clientId: lead.clientId,
      propertyId: property?.id ?? lead.propertyId,
      startsAt,
      endsAt,
      status: AppointmentStatus.AGENDADA,
      createdBy: 'bot',
      channel: conversation?.channel ?? null,
      // Atiende el asesor del lead (si tiene); si no, queda sin asignar para que el equipo la asigne.
      assignedUserId: lead.assignedUserId,
    };
    const googleEventId = input.googleEventId || null;
    // Si el mismo evento cambia de hora, los recordatorios se vuelven a programar.
    const previous = googleEventId
      ? await this.prisma.appointment.findUnique({
          where: { googleEventId },
          select: { startsAt: true },
        })
      : null;
    const moved =
      !!previous && previous.startsAt.getTime() !== startsAt.getTime();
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
                  reminderSent: false,
                  reminderAt: null,
                  reminderVia: null,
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
    await this.core.notifyStageChange(
      lead,
      lead.stage,
      LeadStage.CITA_AGENDADA,
      null,
      'cita agendada por el asistente',
    );
    await this.core.addEvent(
      lead.id,
      'cita',
      { appointmentId: appointment.id, startsAt, propertyCode: property?.code },
      'bot',
    );
    const who =
      [lead.firstName, lead.lastName].filter(Boolean).join(' ') ||
      lead.identity.externalId;
    const when = startsAt.toLocaleString('es-EC', {
      timeZone: 'America/Guayaquil',
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    await this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      'Nueva cita agendada por el asistente',
      `${who} – ${property?.code ?? lead.property?.code ?? 'propiedad por confirmar'} – ${when}`,
      lead,
    );
    // Aviso al agente asignado (WhatsApp por la línea ADMIN + notificación). Nunca corta el agendamiento.
    if (appointment.assignedUserId && !appointment.assignedNoticeAt) {
      await this.advisorNotices
        ?.noticeAssigned(appointment.id)
        .catch(() => undefined);
    }
    return { ok: true, appointmentId: appointment.id };
  }

  // ── Traspaso a un asesor ───────────────────────────────────────────────────────────────

  /**
   * Avisa a un asesor para que continúe. NO pausa al asistente: sigue atendiendo hasta que el asesor responda en
   * el chat o alguien lo pause. `blocked` viene cuando el traspaso lo causó una respuesta bloqueada por el
   * auditor: la nota interna y el aviso llevan el motivo real (y lo que el asistente quería responder, salvo que
   * tuviera datos sensibles). La nota dice siempre qué quiere el cliente: con el resumen del agente o, si no lo
   * dio, con uno redactado aquí.
   */
  async handoff(
    claims: ConversationClaims,
    reason: string,
    blocked?: { reason?: string | null; reply?: string | null },
    /** Sin respuesta al cliente: el asesor recibe la pregunta exacta como pendiente. */
    silent = false,
    /** Quiere vender su propiedad o hizo una oferta: sigue una persona y el asistente queda en espera. */
    hold: HoldReason | null = null,
    summary?: string | null,
  ) {
    const lead = await this.loadLead(claims);
    const [last, turn] = await Promise.all([
      this.lastClientMessage(claims),
      this.turnMessages(claims),
    ]);
    const seller = hold === 'quiere_vender';
    const offer = hold === 'oferta_concreta';
    const images = turn.flatMap((m) => imagesOf(m.attachments));
    const documents = turn.flatMap((m) => documentsOf(m.attachments));
    // La oferta la contesta solo una persona. Quien envía una imagen o un archivo siempre recibe un mensaje breve,
    // salvo que quede en espera.
    if (offer) silent = true;
    else if ((images.length || documents.length) && !seller) silent = false;
    const said = turn.length
      ? turn.map((m) => captionOf(m.content)).filter(Boolean)
      : [last.text].filter(Boolean);
    const context = {
      channel: last.channel,
      text: said.join(' · ').slice(0, 500),
    };
    if (blocked?.reason) reason = 'el asistente no pudo enviar su respuesta';
    const resumen =
      summary?.trim() || (await this.summarizeConversation(claims, reason));
    await this.core.addEvent(
      lead.id,
      'traspaso',
      {
        motivo: reason,
        ...(resumen ? { resumen } : {}),
        ...(images.length ? { imagen: true } : {}),
        ...(offer ? { oferta: true, propiedad: lead.property?.code ?? null } : {}),
        ...(silent
          ? {
              sinRespuesta: true,
              pregunta: context.text,
              // El asistente sigue activo: estos mensajes no se le vuelven a presentar (pending-messages.ts).
              mensajes: claims.mids ?? [],
            }
          : {}),
        ...(blocked?.reason ? { bloqueo: blocked.reason } : {}),
      },
      'bot',
    );
    if (hold) await this.core.pauseLead(lead.id, hold);

    const prefs = (lead.client?.contactPreferences ??
      lead.contactPreferences) as ContactPreferences | null;
    const warning = preferencesSummary(prefs);
    const who =
      [
        lead.firstName ?? lead.client?.firstName,
        lead.lastName ?? lead.client?.lastName,
      ]
        .filter(Boolean)
        .join(' ') || 'Sin nombre';
    const phone = leadPhone(lead) ?? '—';
    const profile = lead.profile
      ? renderProfile(lead.profile as ClientProfile)
      : 'Sin intereses captados.';
    const note = [
      seller ? '🏷️ QUIERE VENDER SU PROPIEDAD' : null,
      offer ? '💰 OFERTA CONCRETA: negocia solo un asesor' : null,
      hold ? `Detalle: ${reason}` : null,
      warning,
      silent ? '⏳ PENDIENTE DE RESPONDER: el asistente no contestó al cliente.' : null,
      hold ? null : `🤝 Traspaso del asistente — motivo: ${reason}`,
      resumen ? `Resumen: ${resumen}` : null,
      ...images.map(
        (a) =>
          `🖼️ Imagen: ${a.description || 'el cliente envió una imagen (no se pudo describir)'}`,
      ),
      ...documents.map(() => '📎 Archivo: el cliente envió un documento.'),
      images.length || documents.length
        ? this.whereToSeeImage(context.channel)
        : null,
      said.length
        ? `${said.length > 1 ? 'Mensajes' : 'Mensaje'} del cliente: ${said.map((t) => `«${t.slice(0, 500)}»`).join(' · ')}`
        : null,
      context.channel ? `Canal: ${context.channel}` : null,
      blocked?.reason ? `⛔ ${blocked.reason}` : null,
      blocked?.reply
        ? `El asistente quería responder: «${blocked.reply}»`
        : null,
      `Cliente: ${who} · ${phone} · ref ${lead.refCode}`,
      `Interés: ${profile}`,
      lead.property
        ? `Propiedad: ${lead.property.code} (${TYPE_LABEL[lead.property.propertyType]}${lead.property.city ? `, ${lead.property.city.name}` : ''})`
        : null,
      hold
        ? 'El asistente quedó en espera: no responderá hasta que lo reactives en el lead (Asistente pausado).'
        : 'El asistente sigue activo. Si respondes en este chat, se pausa.',
    ]
      .filter(Boolean)
      .join('\n');

    const question = silent && context.text ? ` · «${context.text.slice(0, 160)}»` : '';
    await this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      seller
        ? 'Cliente quiere vender su propiedad'
        : offer
          ? 'Cliente hizo una oferta'
        : silent
          ? 'Cliente pendiente de responder'
          : blocked?.reason
            ? 'El asistente necesita que revises una conversación'
            : 'Cliente pide hablar con un asesor',
      `${who} (${phone}): ${blocked?.reason ?? reason}${resumen ? ` · ${resumen.slice(0, 200)}` : ''}${question}${lead.property ? ` · ${lead.property.code}` : ''}${warning ? ` · ${warning}` : ''}`,
      lead,
      { push: true },
    );
    return { ok: true, nota_interna: note, sinRespuesta: silent };
  }

  /** El cliente envió una imagen o un archivo en este turno (sin contar stickers ni publicaciones ya identificadas). */
  async turnHasImages(claims: ConversationClaims): Promise<boolean> {
    const turn = await this.turnMessages(claims);
    return turn.some(
      (m) =>
        imagesOf(m.attachments).length > 0 ||
        documentsOf(m.attachments).length > 0,
    );
  }

  /** Mensajes del cliente que se atienden en este turno, del más antiguo al más reciente. */
  private async turnMessages(claims: ConversationClaims) {
    if (!claims.mids?.length) return [];
    return this.prisma.message.findMany({
      where: { id: { in: claims.mids }, conversationId: claims.cid },
      orderBy: { sentAt: 'asc' },
      select: { content: true, attachments: true },
    });
  }

  /** En la línea del asesor (Evolution) Chatwoot es solo un espejo de texto: la imagen o el archivo están en su celular. */
  private whereToSeeImage(channel: LeadChannel | null): string {
    return channel === LeadChannel.WHATSAPP_ASESOR ||
      channel === LeadChannel.WHATSAPP_ADMIN
      ? 'Véala en el WhatsApp del asesor: aquí no aparece.'
      : 'Véala en este chat.';
  }

  private async summarizeConversation(
    claims: ConversationClaims,
    reason: string,
  ): Promise<string | null> {
    if (!this.noteAi) return null;
    const messages = await this.prisma.message.findMany({
      where: { conversationId: claims.cid },
      orderBy: { sentAt: 'desc' },
      take: SUMMARY_MESSAGES,
      select: { senderType: true, content: true, attachments: true },
    });
    const transcript = collapseBotPhotos(messages.reverse())
      .map(
        (m): TranscriptLine => ({
          de:
            m.senderType === MessageSender.CONTACT
              ? 'cliente'
              : m.senderType === MessageSender.BOT
                ? 'asistente'
                : 'asesor',
          texto: messageTextForAgent(m.content, m.attachments).slice(0, 600),
        }),
      )
      .filter((m) => m.texto);
    return this.noteAi.summarize(transcript, reason);
  }

  /** Avisa al asesor sin pausar el bot y, solo si el aviso salió, entrega el número autorizado. */
  async notifyAdvisor(claims: ConversationClaims, reason: string) {
    const lead = await this.loadLead(claims);
    const [config, context] = await Promise.all([
      this.prisma.configuration.findFirst({ select: { phone: true } }),
      this.lastClientMessage(claims),
    ]);
    const who =
      [lead.firstName, lead.lastName].filter(Boolean).join(' ') || 'Sin nombre';
    const delivered = await this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      'El cliente pidió un número para llamar',
      `${who} (${leadPhone(lead) ?? '—'}): ${reason}${context.text ? ` · «${context.text.slice(0, 160)}»` : ''}`,
      lead,
      { push: true },
    );
    await this.core.addEvent(lead.id, 'aviso', { motivo: reason }, 'bot');
    if (!delivered || !config?.phone?.trim()) {
      return { ok: false, nota: 'No compartas ningún número; dile que en breve le escriben.' };
    }
    return { ok: true, telefono: config.phone.trim() };
  }

  private async lastClientMessage(claims: ConversationClaims) {
    const message = await this.prisma.message.findFirst({
      where: { conversationId: claims.cid, direction: MessageDirection.IN },
      orderBy: { sentAt: 'desc' },
      select: { content: true, conversation: { select: { channel: true } } },
    });
    return {
      text: (message?.content ?? '').slice(0, 500),
      channel: message?.conversation.channel ?? null,
    };
  }

  /** El cliente aceptó que se le escriba otro día ("mañana le aviso"). Lo envía LeadFollowupsService. */
  async scheduleFollowup(
    claims: ConversationClaims,
    input: { fecha: string; evidenceMessageId: string },
    now = new Date(),
  ) {
    await this.evidence(claims, input.evidenceMessageId);
    const day = new Date(
      Date.parse(`${input.fecha}T00:00:00Z`) - ECUADOR_OFFSET_MINUTES * 60_000,
    );
    const valid =
      !Number.isNaN(day.getTime()) &&
      ecuadorWallClock(day).ymd === input.fecha &&
      input.fecha > ecuadorWallClock(now).ymd &&
      day.getTime() - now.getTime() <= MAX_FOLLOWUP_DAYS * 86_400_000;
    if (!valid)
      return {
        ok: false,
        nota: `Ese día no sirve: debe ser desde mañana y dentro de ${MAX_FOLLOWUP_DAYS} días. Pregúntale qué día prefiere.`,
      };
    const [lead, settings] = await Promise.all([
      this.loadLead(claims),
      this.prisma.leadCaptureSettings.findFirst({
        select: { alertsSendHours: true, nonWorkingDays: true },
      }),
    ]);
    const at = nextAllowedSlot(day, {
      sendHours: settings?.alertsSendHours as WeeklySchedule | null,
      nonWorkingDays: (settings?.nonWorkingDays ?? []).map((d) =>
        d.toISOString().slice(0, 10),
      ),
      prefs: (lead.client?.contactPreferences ??
        lead.contactPreferences) as ContactPreferences | null,
    });
    await this.prisma.lead.update({
      where: { id: lead.id },
      data: { agreedFollowupAt: at },
    });
    await this.core.addEvent(
      lead.id,
      'seguimiento_acordado',
      { para: at.toISOString(), evidencia: input.evidenceMessageId },
      'bot',
    );
    return {
      ok: true,
      dia: spokenDay(at, now),
      nota: 'Confírmale que le escribes ese día para saber si tomaron una decisión.',
    };
  }

  // ── Avisos de nuevas propiedades (preferencia del cliente) ──────────────────────────────

  async setAlertsPreference(
    claims: ConversationClaims,
    input: {
      preference: 'REQUESTED' | 'OPTED_OUT';
      evidenceMessageId: string;
      criteria?: string;
    },
  ) {
    const quote = await this.evidence(claims, input.evidenceMessageId);
    const lead = await this.loadLead(claims);
    if (!lead.clientId) {
      return {
        ok: false,
        faltan: [
          !lead.firstName ? 'nombre' : null,
          !leadPhone(lead) ? 'telefono_whatsapp' : null,
        ].filter(Boolean),
        nota: 'Primero guarda el nombre (y el WhatsApp, en el campo phone, si escribe por Messenger/Instagram) con guardar_datos_cliente.',
      };
    }
    await this.prisma.client.update({
      where: { id: lead.clientId },
      data: {
        alertsPreference: input.preference as AlertsPreference,
        alertsPreferenceAt: new Date(),
        alertsPreferenceSource: 'bot',
        alertsPreferenceEvidence: {
          message_id: input.evidenceMessageId,
          text: quote.slice(0, 300),
        },
      },
    });
    await this.core.addEvent(
      lead.id,
      'aviso',
      { preferencia: input.preference, criterio: input.criteria ?? null },
      'bot',
    );
    return { ok: true, preferencia: input.preference };
  }
}
