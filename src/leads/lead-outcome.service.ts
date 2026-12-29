import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LeadStage, UserType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProfilesService } from '../profiles/profiles.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { CALL_DONE_EVENT } from '../lead-capture/call-events';
import { LeadsService } from './leads.service';
import { ADVISOR_CHECK_EVENT } from './my-work.rules';

export const LEAD_OUTCOMES = ['SI', 'NO', 'SIGUE', 'GANADO'] as const;
export type LeadOutcome = (typeof LEAD_OUTCOMES)[number];

/** Desde qué etapas se puede responder cada cosa en "Te toca a ti". */
const ALLOWED_FROM: Record<LeadOutcome, LeadStage[]> = {
  SI: [LeadStage.VISITA_REALIZADA],
  NO: [LeadStage.VISITA_REALIZADA, LeadStage.NEGOCIACION],
  SIGUE: [LeadStage.VISITA_REALIZADA, LeadStage.NEGOCIACION],
  GANADO: [LeadStage.NEGOCIACION],
};
const STAGE_FOR: Record<Exclude<LeadOutcome, 'SIGUE'>, LeadStage> = {
  SI: LeadStage.NEGOCIACION,
  NO: LeadStage.PERDIDO,
  GANADO: LeadStage.GANADO,
};

/** Respuestas rápidas del asesor sobre un lead: sigue, no sigue, sigue en trámite o se cerró. */
@Injectable()
export class LeadOutcomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: ProfilesService,
    private readonly core: CaptureCoreService,
    private readonly leads: LeadsService,
  ) {}

  /** Un asesor responde por lo suyo aunque no pueda editar Leads; lo ajeno, solo ADMIN o quien edita Leads. */
  async assertCanResolve(userId: string, ownerIds: (string | null)[]) {
    if (ownerIds.includes(userId)) return;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { type: true },
    });
    if (user?.type === UserType.ADMIN) return;
    if (await this.profiles.userCan(userId, 'leads', 'edit')) return;
    throw new ForbiddenException('Este lead lo lleva otro asesor');
  }

  async resolve(
    leadId: string,
    result: LeadOutcome,
    note: string | null | undefined,
    userId: string,
  ) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { stage: true, assignedUserId: true },
    });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    await this.assertCanResolve(userId, [lead.assignedUserId]);
    if (!ALLOWED_FROM[result].includes(lead.stage))
      throw new ConflictException(
        'El lead ya cambió de etapa. Actualiza la lista.',
      );

    if (result === 'SIGUE') {
      await this.core.addEvent(
        leadId,
        ADVISOR_CHECK_EVENT,
        { etapa: lead.stage, nota: note?.trim() || null },
        `usuario:${userId}`,
      );
    } else {
      await this.setStage(leadId, STAGE_FOR[result], note, userId);
    }
    return { ok: true };
  }

  /** "Ya le llamé": cierra la llamada que se le prometió al cliente. */
  async called(leadId: string, userId: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { assignedUserId: true },
    });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    await this.assertCanResolve(userId, [lead.assignedUserId]);
    await this.core.addEvent(leadId, CALL_DONE_EVENT, {}, `usuario:${userId}`);
    return { ok: true };
  }

  /** Decisión del cliente después de una visita: la usa el resultado de la cita. */
  async decide(
    leadId: string,
    result: 'SI' | 'NO',
    note: string | null | undefined,
    userId: string,
  ) {
    await this.setStage(leadId, STAGE_FOR[result], note, userId);
  }

  private async setStage(
    leadId: string,
    stage: LeadStage,
    note: string | null | undefined,
    userId: string,
  ) {
    const reason = note?.trim();
    if (reason && stage !== LeadStage.PERDIDO)
      throw new BadRequestException('El motivo solo se guarda si no sigue');
    await this.leads.update(
      leadId,
      { stage, ...(reason ? { lostReason: reason } : {}) },
      userId,
    );
  }
}
