import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, UserType } from '@prisma/client';
import {
  CALL_DONE_EVENT,
  CALL_PROMISED_EVENT,
} from '../lead-capture/call-events';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { leadPhone, toE164 } from '../lead-capture/utils/phone';
import {
  DEFAULT_VISIT_HOURS,
  ecuadorWallClock,
  type WeeklySchedule,
} from '../lead-capture/utils/schedule';
import { AppointmentAdvisorNoticesService } from '../outreach/appointment-advisor-notices.service';
import { whenLabel } from '../outreach/outreach-rules';
import { PrismaService } from '../prisma/prisma.service';
import { nextAllowedSlot } from '../property-alerts/alert-schedule';
import type { ConversationClaims } from './conversation-token';
import { spokenDay } from './spoken-when';

/** "En unos 15 minutos me desocupo y le llamo". */
const CALL_MINUTES = 15;
/** Minutos antes de la llamada en que se le escribe al asesor por WhatsApp. */
const REMINDER_MINUTES = 5;

const LEAD_INCLUDE = {
  identity: true,
  client: { select: { phone: true } },
  property: { select: { code: true } },
  assignedUser: { select: { phone: true } },
} satisfies Prisma.LeadInclude;
type LeadRow = Prisma.LeadGetPayload<{ include: typeof LEAD_INCLUDE }>;

export interface CallResult {
  ok: boolean;
  /** Cuándo se le puede decir al cliente que le llaman. */
  cuando?: string;
  falta?: string;
  nota: string;
}

/**
 * El cliente pide que le llamen. Llama una persona del equipo: aquí se le avisa por la plataforma y se decide
 * qué se le puede prometer al cliente según el horario de atención. Sin aviso entregado no hay promesa.
 * Unos minutos antes de la llamada, el asesor recibe el recordatorio por WhatsApp (línea ADMIN).
 */
@Injectable()
export class AgentCallbackService {
  private readonly logger = new Logger(AgentCallbackService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly core: CaptureCoreService,
    private readonly notices: AppointmentAdvisorNoticesService,
  ) {}

  async request(
    claims: ConversationClaims,
    reason: string,
    now = new Date(),
  ): Promise<CallResult> {
    const lead = await this.prisma.lead.findUnique({
      where: { id: claims.lid },
      include: LEAD_INCLUDE,
    });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    const phone = leadPhone(lead);
    if (!phone)
      return {
        ok: false,
        falta: 'telefono_whatsapp',
        nota: 'Todavía no prometas la llamada: pídele su número, guárdalo con guardar_datos_cliente (campo phone) y vuelve a usar solicitar_llamada.',
      };

    const promisedFor = (await this.pendingCall(lead.id))?.due;
    if (promisedFor && promisedFor > now)
      return {
        ok: true,
        cuando: this.label(promisedFor, now),
        nota: 'Ya se le avisó al asesor. Confírmale con amabilidad que le llaman en ese momento.',
      };

    const { due, inHours } = await this.nextCall(now);
    const cuando = inHours
      ? `en unos ${CALL_MINUTES} minutos`
      : this.label(due, now);
    if (!(await this.notify(lead, phone, reason, cuando)))
      return {
        ok: false,
        nota: 'No se pudo avisar a nadie: no prometas la llamada ni una hora. Usa pasar_a_vendedor con el motivo "pide que le llamen" y dile que en breve le escriben.',
      };
    await this.core.addEvent(
      lead.id,
      CALL_PROMISED_EVENT,
      {
        para: due.toISOString(),
        motivo: reason,
        propiedad: lead.property?.code ?? null,
      },
      'bot',
    );
    // Si la llamada anterior ya se pasó de hora o falta muy poco, el WhatsApp sale enseguida.
    const reminder = promisedFor
      ? now
      : new Date(
          Math.max(now.getTime(), due.getTime() - REMINDER_MINUTES * 60_000),
        );
    await this.prisma.lead.update({
      where: { id: lead.id },
      data: { callReminderAt: reminder },
    });
    if (promisedFor)
      return {
        ok: true,
        nota: 'La llamada anterior todavía no se ha hecho y se volvió a avisar al asesor. Discúlpate por la espera y dile que ya se le insistió, sin prometer otra hora.',
      };
    return {
      ok: true,
      cuando,
      nota: inHours
        ? 'Dile que en unos 15 minutos se desocupa y le llama.'
        : 'Ahora no es horario de atención: dile que le llaman en ese momento, no antes.',
    };
  }

  /** Cada minuto: WhatsApp al asesor para las llamadas que ya tocan. */
  @Cron('* * * * *')
  async sendCallReminders(now = new Date()): Promise<void> {
    const due = await this.prisma.lead.findMany({
      where: { callReminderAt: { lte: now } },
      select: { id: true },
      orderBy: { callReminderAt: 'asc' },
      take: 50,
    });
    for (const { id } of due)
      await this.remind(id, now).catch((error) =>
        this.logger.warn(
          `No se pudo recordar la llamada del lead ${id}: ${error instanceof Error ? error.message : error}`,
        ),
      );
  }

  private async remind(leadId: string, now: Date): Promise<void> {
    // Reclama el recordatorio: si otro proceso ya lo tomó, no se repite.
    const { count } = await this.prisma.lead.updateMany({
      where: { id: leadId, callReminderAt: { lte: now } },
      data: { callReminderAt: null },
    });
    if (!count) return;
    const [lead, call] = await Promise.all([
      this.prisma.lead.findUnique({
        where: { id: leadId },
        include: LEAD_INCLUDE,
      }),
      this.pendingCall(leadId),
    ]);
    const phone = lead && leadPhone(lead);
    if (!lead || !phone || !call) return;

    const minutes = Math.ceil((call.due.getTime() - now.getTime()) / 60_000);
    const title =
      minutes > 1
        ? `Llamar a un cliente en ${minutes} minutos`
        : 'Llamar ahora a un cliente';
    const who = this.nameOf(lead);
    const property = lead.property?.code;
    const text = [
      `📞 *${title}* (${whenLabel(call.due, now)})`,
      `👤 ${who} · ${phone}`,
      property ? `🏡 Propiedad: ${property}` : null,
      call.reason ? `📝 ${call.reason}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    if (await this.whatsapp(lead, text)) return;
    // Sin WhatsApp (línea caída o sin número en su perfil): al menos la notificación del navegador.
    await this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      title,
      `${who} (${phone})${call.reason ? `: ${call.reason}` : ''}${property ? ` · ${property}` : ''}`,
      lead,
      { push: true },
    );
  }

  /** Llamada prometida que aún no se ha hecho. */
  private async pendingCall(
    leadId: string,
  ): Promise<{ due: Date; reason: string | null } | null> {
    const last = (type: string) =>
      this.prisma.leadEvent.findFirst({
        where: { leadId, type },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, detail: true },
      });
    const [promised, done] = await Promise.all([
      last(CALL_PROMISED_EVENT),
      last(CALL_DONE_EVENT),
    ]);
    if (!promised || (done && done.createdAt >= promised.createdAt))
      return null;
    const detail = promised.detail as { para?: string; motivo?: string } | null;
    return {
      due: detail?.para ? new Date(detail.para) : promised.createdAt,
      reason: detail?.motivo ?? null,
    };
  }

  private async nextCall(now: Date) {
    const settings = await this.prisma.leadCaptureSettings.findFirst({
      select: { visitHours: true, nonWorkingDays: true },
    });
    const hours = settings?.visitHours as WeeklySchedule | null | undefined;
    const slot = nextAllowedSlot(now, {
      sendHours:
        hours && Object.keys(hours).length ? hours : DEFAULT_VISIT_HOURS,
      nonWorkingDays: (settings?.nonWorkingDays ?? []).map((d) =>
        d.toISOString().slice(0, 10),
      ),
    });
    const inHours = slot.getTime() === now.getTime();
    return {
      inHours,
      due: inHours ? new Date(now.getTime() + CALL_MINUTES * 60_000) : slot,
    };
  }

  /** "en unos 10 minutos" si falta poco; si no, "mañana en la mañana". */
  private label(due: Date, now: Date): string {
    const minutes = Math.ceil((due.getTime() - now.getTime()) / 60_000);
    if (minutes <= CALL_MINUTES) return `en unos ${minutes} minutos`;
    const part =
      ecuadorWallClock(due).minutes < 12 * 60 ? 'en la mañana' : 'en la tarde';
    return `${spokenDay(due, now)} ${part}`;
  }

  private nameOf(lead: LeadRow): string {
    return (
      [lead.firstName, lead.lastName].filter(Boolean).join(' ') || 'Sin nombre'
    );
  }

  /** Aviso inmediato por la plataforma. */
  private notify(
    lead: LeadRow,
    phone: string,
    reason: string,
    when: string,
  ): Promise<boolean> {
    const property = lead.property?.code;
    return this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      'Llamar a un cliente',
      `${this.nameOf(lead)} (${phone}) espera una llamada ${when}: ${reason}${property ? ` · ${property}` : ''}`,
      lead,
      { push: true },
    );
  }

  /** WhatsApp al asesor del lead o, si no tiene, a los administradores. true si salió al menos uno. */
  private async whatsapp(lead: LeadRow, text: string): Promise<boolean> {
    const phones = lead.assignedUserId
      ? [lead.assignedUser?.phone]
      : (
          await this.prisma.user.findMany({
            where: { type: UserType.ADMIN, isActive: true },
            select: { phone: true },
          })
        ).map((u) => u.phone);
    const results = await Promise.all(
      phones
        .map((p) => toE164(p))
        .filter((p): p is string => !!p)
        .map((p) =>
          this.notices.send(p, text).then(
            (r) => r.ok,
            () => false,
          ),
        ),
    );
    return results.some(Boolean);
  }
}
