import { Injectable } from '@nestjs/common';
import {
  AlertsPreference,
  AppointmentStatus,
  FeedbackRating,
  FeedbackReason,
  IdentityKind,
  Lead,
  LeadStage,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CaptureCoreService } from './capture-core.service';
import { normalizeForKeyword } from './keyword-matcher.service';
import { toE164 } from './utils/phone';

const H = 3600_000;
const norm = (s: string | null) =>
  normalizeForKeyword(s ?? '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Botones de las plantillas de la fase 8 (normalizados: sin tildes, minúsculas). */
const CONFIRM = 'confirmo asistencia';
const RESCHEDULE = 'necesito reprogramar';
const MORE = 'si cuentame mas';
const NOT_INTERESTED = 'ya no me interesa';
const OPT_OUT = 'no deseo recibir avisos';

export type OutreachReplyKind = 'cita_confirmada' | 'cita_reprogramar' | 'seguimiento_interesado' | 'seguimiento_no' | 'seguimiento_baja';

const fmt = (d: Date) =>
  d.toLocaleString('es-EC', { timeZone: 'America/Guayaquil', weekday: 'long', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Botones de los recordatorios de visita (BRE-40) y del seguimiento de leads fríos (BRE-43),
 * en la línea EMPRESA. Solo actúa si a ese teléfono se le envió la plantilla hace poco.
 * Después, el agente sigue la conversación (confirma, ofrece pasar con el asesor o se despide).
 */
@Injectable()
export class OutreachRepliesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly core: CaptureCoreService,
  ) {}

  async onIncoming(input: { phone: string; content: string | null; lead: Lead; messageId: string }): Promise<{ kind: OutreachReplyKind } | null> {
    const phone = toE164(input.phone);
    if (!phone) return null;
    const text = norm(input.content);
    if (text === CONFIRM || text === RESCHEDULE) return this.appointmentReply(phone, text, input);
    if (text === MORE || text === NOT_INTERESTED || text === OPT_OUT) return this.followupReply(phone, text, input);
    return null;
  }

  private samePhone(phone: string) {
    return [
      { lead: { identity: { kind: IdentityKind.PHONE, externalId: phone } } },
      { client: { phone: { contains: phone.slice(-9) } } },
    ];
  }

  private async appointmentReply(phone: string, text: string, input: { lead: Lead; messageId: string }) {
    const now = Date.now();
    const appt = await this.prisma.appointment.findFirst({
      where: {
        status: { in: [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA] },
        startsAt: { gt: new Date(now - 2 * H) },
        AND: [
          { OR: [{ reminderAt: { gte: new Date(now - 48 * H) } }, { reminder24hAt: { gte: new Date(now - 48 * H) } }, { reminder2hAt: { gte: new Date(now - 48 * H) } }] },
          { OR: this.samePhone(phone) },
        ],
      },
      orderBy: { startsAt: 'asc' },
      include: {
        property: { select: { code: true } },
        lead: { select: { id: true, assignedUserId: true, firstName: true, lastName: true } },
        client: { select: { firstName: true, lastName: true } },
      },
    });
    if (!appt) return null;

    const leadId = appt.leadId ?? input.lead.id;
    const leadForNotice = appt.leadId ? ((await this.prisma.lead.findUnique({ where: { id: appt.leadId } })) ?? input.lead) : input.lead;
    const who =
      [appt.lead?.firstName ?? appt.client?.firstName, appt.lead?.lastName ?? appt.client?.lastName].filter(Boolean).join(' ') || phone;
    const where = appt.property?.code ?? 'la visita';

    if (text === CONFIRM) {
      await this.prisma.appointment.update({
        where: { id: appt.id },
        data: { status: AppointmentStatus.CONFIRMADA, confirmedAt: appt.confirmedAt ?? new Date() },
      });
      await this.core.addEvent(leadId, 'cita', { appointmentId: appt.id, estado: AppointmentStatus.CONFIRMADA, por: 'cliente', messageId: input.messageId }, 'cliente');
      await this.core.notifyOwnerOrAdmins(appt.lead?.assignedUserId ?? input.lead.assignedUserId, 'Visita confirmada', `${who} confirmó la visita a ${where} (${fmt(appt.startsAt)}).`, leadForNotice);
      return { kind: 'cita_confirmada' as const };
    }

    await this.prisma.appointment.update({ where: { id: appt.id }, data: { rescheduleRequestedAt: new Date() } });
    await this.core.addEvent(leadId, 'cita', { appointmentId: appt.id, pide: 'reprogramar', messageId: input.messageId }, 'cliente');
    await this.core.notifyOwnerOrAdmins(
      appt.lead?.assignedUserId ?? input.lead.assignedUserId,
      'Piden reprogramar una visita',
      `${who} necesita reprogramar la visita a ${where} (${fmt(appt.startsAt)}). Coordina el nuevo horario y actualiza la cita.`,
      leadForNotice,
    );
    return { kind: 'cita_reprogramar' as const };
  }

  private async followupReply(phone: string, text: string, input: { lead: Lead; messageId: string }) {
    const lead = await this.prisma.lead.findFirst({
      where: {
        followupSentAt: { gte: new Date(Date.now() - 7 * 24 * H) },
        OR: [{ identity: { kind: IdentityKind.PHONE, externalId: phone } }, { client: { phone: { contains: phone.slice(-9) } } }],
        events: { some: { type: 'seguimiento', createdAt: { gte: new Date(Date.now() - 7 * 24 * H) } } },
      },
      orderBy: { followupSentAt: 'desc' },
      include: { client: { select: { id: true, phone: true } } },
    });
    if (!lead) return null;
    const evidence = { message_id: input.messageId, text, lead_id: lead.id };

    if (text === MORE) {
      await this.core.addEvent(lead.id, 'seguimiento_respuesta', { respuesta: 'interesado' }, 'cliente');
      return { kind: 'seguimiento_interesado' as const };
    }

    if (text === NOT_INTERESTED) {
      await this.prisma.lead.update({
        where: { id: lead.id },
        data: { stage: LeadStage.PERDIDO, lostReason: 'Respondió "Ya no me interesa" al seguimiento', followupsStopped: true },
      });
      await this.core.notifyStageChange(lead, lead.stage, LeadStage.PERDIDO, null, 'respondió "Ya no me interesa"');
      if (lead.clientId && lead.propertyId) {
        const already = await this.prisma.recommendationFeedback.findFirst({
          where: { propertyId: lead.propertyId, clientId: lead.clientId, deletedAt: null },
        });
        if (!already) {
          await this.prisma.recommendationFeedback.create({
            data: {
              propertyId: lead.propertyId,
              clientId: lead.clientId,
              rating: FeedbackRating.dislike,
              reason: FeedbackReason.otro,
              comment: 'Respondió "Ya no me interesa" al seguimiento.',
            },
          });
        }
      }
      await this.core.addEvent(lead.id, 'seguimiento_respuesta', { respuesta: 'no_me_interesa', etapa: LeadStage.PERDIDO }, 'cliente');
      return { kind: 'seguimiento_no' as const };
    }

    // "No deseo recibir avisos": se detienen los seguimientos y, si es cliente, deja de recibir avisos.
    await this.prisma.lead.update({ where: { id: lead.id }, data: { followupsStopped: true } });
    if (lead.client && toE164(lead.client.phone) === phone) {
      await this.prisma.client.update({
        where: { id: lead.client.id },
        data: {
          alertsPreference: AlertsPreference.OPTED_OUT,
          alertsPreferenceAt: new Date(),
          alertsPreferenceSource: 'boton_plantilla',
          alertsPreferenceEvidence: evidence,
        },
      });
    }
    await this.core.addEvent(lead.id, 'seguimiento_respuesta', { respuesta: 'baja', preferencia: 'OPTED_OUT' }, 'cliente');
    return { kind: 'seguimiento_baja' as const };
  }
}
