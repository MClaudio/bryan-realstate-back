import { Injectable } from '@nestjs/common';
import { AlertsPreference, FeedbackRating, FeedbackReason, Lead, LeadChannel, LeadStage, PropertyAlertStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CaptureCoreService } from './capture-core.service';
import { normalizeForKeyword } from './keyword-matcher.service';
import { toE164 } from './utils/phone';

const REPLY_WINDOW_MS = 7 * 24 * 3600_000;
const ANSWERABLE: PropertyAlertStatus[] = [
  PropertyAlertStatus.SENT,
  PropertyAlertStatus.DELIVERED,
  PropertyAlertStatus.READ,
  PropertyAlertStatus.REPLIED,
];

/** Textos de los botones de la plantilla "nueva_propiedad_interes" (normalizados). */
const OPT_OUT_BUTTON = 'no deseo recibir avisos';
const DECLINE_BUTTON = 'no me interesa';
/** Pedidos claros de baja escritos a mano (además del botón). El agente cubre los demás con cancelar_avisos. */
const OPT_OUT_TEXT = [
  /\bno (me )?(manden|envien|mande|envie) (mas )?(propiedades|avisos|mensajes)\b/,
  /\bya no me (avisen|avises|escriban|escribas)\b/,
  /^(stop|baja|darme de baja)$/,
];

export type AlertReplyKind = 'opt_out' | 'declined' | 'replied';

export interface AlertReplyResult {
  kind: AlertReplyKind;
  alertId: string;
  propertyId: string;
}

/**
 * Respuestas de los clientes a los avisos de nuevas propiedades (fase 7), en la línea EMPRESA:
 * - "No deseo recibir avisos" (o un pedido claro de baja) → el cliente queda OPTED_OUT.
 * - "No me interesa" → el aviso queda DECLINED y se registra un "no me gusta" para el recomendador.
 * - Cualquier otra respuesta en 7 días → REPLIED; el lead toma esa propiedad de interés.
 * Después, el agente sigue la conversación normalmente (confirma la baja o envía la ficha).
 */
@Injectable()
export class AlertRepliesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly core: CaptureCoreService,
  ) {}

  async onIncoming(input: {
    phone: string;
    content: string | null;
    lead: Lead;
    leadCreated: boolean;
    messageId: string;
  }): Promise<AlertReplyResult | null> {
    const phone = toE164(input.phone);
    if (!phone) return null;
    const alert = await this.prisma.propertyAlert.findFirst({
      where: {
        status: { in: ANSWERABLE },
        sentAt: { gte: new Date(Date.now() - REPLY_WINDOW_MS) },
        client: { phone: { contains: phone.slice(-9) } },
      },
      orderBy: { sentAt: 'desc' },
      include: { client: { select: { id: true, phone: true } }, property: { select: { id: true, code: true } } },
    });
    if (!alert || toE164(alert.client.phone) !== phone) return null;

    const text = normalizeForKeyword(input.content ?? '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
    const now = new Date();
    const evidence = { message_id: input.messageId, text: (input.content ?? '').slice(0, 300), alert_id: alert.id };

    if (text === OPT_OUT_BUTTON || OPT_OUT_TEXT.some((re) => re.test(text))) {
      await this.prisma.client.update({
        where: { id: alert.clientId },
        data: {
          alertsPreference: AlertsPreference.OPTED_OUT,
          alertsPreferenceAt: now,
          alertsPreferenceSource: text === OPT_OUT_BUTTON ? 'boton_plantilla' : 'mensaje',
          alertsPreferenceEvidence: evidence,
        },
      });
      await this.prisma.propertyAlert.update({
        where: { id: alert.id },
        data: { status: PropertyAlertStatus.DECLINED, repliedAt: alert.repliedAt ?? now, leadId: input.lead.id },
      });
      await this.core.addEvent(input.lead.id, 'aviso', { preferencia: 'OPTED_OUT', propiedad: alert.property.code }, 'cliente');
      return { kind: 'opt_out', alertId: alert.id, propertyId: alert.propertyId };
    }

    if (text === DECLINE_BUTTON) {
      await this.prisma.propertyAlert.update({
        where: { id: alert.id },
        data: { status: PropertyAlertStatus.DECLINED, repliedAt: alert.repliedAt ?? now, leadId: input.lead.id },
      });
      const already = await this.prisma.recommendationFeedback.findFirst({
        where: { propertyId: alert.propertyId, clientId: alert.clientId, deletedAt: null },
      });
      if (!already) {
        await this.prisma.recommendationFeedback.create({
          data: {
            propertyId: alert.propertyId,
            clientId: alert.clientId,
            rating: FeedbackRating.dislike,
            reason: FeedbackReason.otro,
            comment: 'Respondió "No me interesa" al aviso de nueva propiedad.',
          },
        });
      }
      await this.core.addEvent(input.lead.id, 'aviso', { respuesta: 'no_me_interesa', propiedad: alert.property.code }, 'cliente');
      return { kind: 'declined', alertId: alert.id, propertyId: alert.propertyId };
    }

    // "Quiero más info" o cualquier otra respuesta: interesado en esa propiedad.
    if (alert.status !== PropertyAlertStatus.REPLIED) {
      await this.prisma.propertyAlert.update({
        where: { id: alert.id },
        data: { status: PropertyAlertStatus.REPLIED, repliedAt: now, leadId: input.lead.id },
      });
    }
    const leadData: Parameters<PrismaService['lead']['update']>[0]['data'] = {};
    if (!input.lead.propertyId) leadData.property = { connect: { id: alert.propertyId } };
    if (input.leadCreated) leadData.source = LeadChannel.ALERTA;
    if (input.lead.stage === LeadStage.NUEVO || input.lead.stage === LeadStage.CONTACTADO) leadData.stage = LeadStage.INTERESADO;
    if (!input.lead.clientId) leadData.client = { connect: { id: alert.clientId } };
    if (Object.keys(leadData).length) {
      await this.prisma.lead.update({ where: { id: input.lead.id }, data: leadData });
    }
    await this.core.addEvent(input.lead.id, 'aviso', { respuesta: 'interesado', propiedad: alert.property.code }, 'cliente');
    return { kind: 'replied', alertId: alert.id, propertyId: alert.propertyId };
  }
}
