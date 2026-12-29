import { Injectable } from '@nestjs/common';
import { AppointmentStatus, LeadStage, Prisma, UserType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProfilesService } from '../profiles/profiles.service';
import { CLOSED_STAGES } from '../lead-capture/capture-core.service';
import {
  CALL_DONE_EVENT,
  CALL_PROMISED_EVENT,
} from '../lead-capture/call-events';
import { LeadsService } from './leads.service';
import {
  ADVISOR_CHECK_EVENT,
  CALL_REMINDER_DAYS,
  TaskKind,
  endOfEcuadorDay,
  leadTask,
  processMovedAt,
  processSummary,
  sortTasks,
} from './my-work.rules';

const ACTIVE = [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA];
/** Etapas que pueden generar un aviso por sí solas. */
const TASK_STAGES: LeadStage[] = [
  LeadStage.INTERESADO,
  LeadStage.CITA_AGENDADA,
  LeadStage.VISITA_REALIZADA,
  LeadStage.NEGOCIACION,
];

const PERSON = { select: { id: true, firstName: true, lastName: true } };
const PROPERTY = { select: { id: true, code: true, address: true } };

const LEAD_INCLUDE = {
  identity: {
    select: { displayName: true, username: true, externalId: true },
  },
  client: { select: { firstName: true, lastName: true } },
  assignedUser: PERSON,
  property: {
    select: {
      id: true,
      code: true,
      address: true,
      deletedAt: true,
      saleProcess: {
        select: {
          paymentMethod: true,
          stages: {
            select: {
              stage: true,
              completed: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      },
    },
  },
  appointments: {
    where: { status: { in: ACTIVE } },
    select: { id: true },
    take: 1,
  },
} satisfies Prisma.LeadInclude;

const APPOINTMENT_INCLUDE = {
  client: { select: { firstName: true, lastName: true } },
  assignedUser: PERSON,
  property: PROPERTY,
  lead: {
    select: {
      id: true,
      refCode: true,
      stage: true,
      firstName: true,
      lastName: true,
      client: { select: { firstName: true, lastName: true } },
      identity: {
        select: { displayName: true, username: true, externalId: true },
      },
      assignedUser: PERSON,
    },
  },
} satisfies Prisma.AppointmentInclude;

type LeadRow = Prisma.LeadGetPayload<{ include: typeof LEAD_INCLUDE }>;
type AppointmentRow = Prisma.AppointmentGetPayload<{
  include: typeof APPOINTMENT_INCLUDE;
}>;

interface Person {
  id: string;
  firstName: string;
  lastName: string;
}

export interface WorkItem {
  key: string;
  since: Date;
  leadId: string | null;
  refCode: string | null;
  stage: LeadStage | null;
  name: string;
  property: { id: string; code: string; address?: string } | null;
  advisor: Person | null;
  appointment: {
    id: string;
    startsAt: Date;
    endsAt: Date;
    assignedUserId: string | null;
  } | null;
  /** Hora en que se le dijo al cliente que le llaman (solo en LLAMAR). */
  callAt: Date | null;
  /** Último mensaje del cliente (RESPONDER) o para qué quiere la llamada (LLAMAR). */
  message: string | null;
  chatwootUrl: string | null;
  process: { progress: number; missing: string | null } | null;
}
export type WorkTask = WorkItem & { kind: TaskKind };

interface LeadWork {
  calls: WorkTask[];
  chats: WorkTask[];
  stageTasks: WorkTask[];
  negotiations: WorkItem[];
  stageCounts: Partial<Record<LeadStage, number>>;
}

/** "Te toca a ti": lo que cada asesor tiene pendiente en sus leads y citas. El ADMIN ve lo de todo el equipo. */
@Injectable()
export class MyWorkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: ProfilesService,
    private readonly leads: LeadsService,
  ) {}

  async overview(userId: string, now = new Date()) {
    // Rol leído de la BD (no del token), por si cambió después de iniciar sesión.
    const [user, seesLeads, seesAppointments] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { type: true },
      }),
      this.profiles.userCan(userId, 'leads', 'access'),
      this.profiles.userCan(userId, 'appointments', 'access'),
    ]);
    const team = user?.type === UserType.ADMIN;

    const [appointments, leadWork] = await Promise.all([
      seesAppointments
        ? this.appointments(team ? null : userId, now)
        : ([] as AppointmentRow[]),
      seesLeads
        ? this.leadWork(team ? null : userId, now)
        : ({
            calls: [],
            chats: [],
            stageTasks: [],
            negotiations: [],
            stageCounts: {},
          } as LeadWork),
    ]);
    const overdue = appointments.filter((a) => a.endsAt <= now);
    const upcoming = appointments.filter((a) => a.endsAt > now);

    const direct: WorkTask[] = [
      ...leadWork.calls,
      ...leadWork.chats,
      ...overdue.map((a) => ({
        ...this.appointmentItem(a),
        kind: 'CITA' as const,
      })),
    ];
    // Un lead con el chat o la cita pendiente no se repite por su etapa.
    const busy = new Set(direct.map((t) => t.leadId));
    return {
      scope: team ? ('team' as const) : ('own' as const),
      tasks: sortTasks([
        ...direct,
        ...leadWork.stageTasks.filter((t) => !busy.has(t.leadId)),
      ]),
      today: upcoming.map((a) => this.appointmentItem(a)),
      stageCounts: leadWork.stageCounts,
      negotiations: leadWork.negotiations,
    };
  }

  /** Citas activas hasta hoy: las que ya pasaron (de cualquier fecha) y las que faltan hoy. */
  private appointments(ownerId: string | null, now: Date) {
    return this.prisma.appointment.findMany({
      where: {
        status: { in: ACTIVE },
        startsAt: { lt: endOfEcuadorDay(now) },
        ...(ownerId
          ? {
              OR: [
                { assignedUserId: ownerId },
                { assignedUserId: null, lead: { assignedUserId: ownerId } },
              ],
            }
          : {}),
      },
      include: APPOINTMENT_INCLUDE,
      orderBy: { startsAt: 'asc' },
    });
  }

  private async leadWork(ownerId: string | null, now: Date): Promise<LeadWork> {
    const mine: Prisma.LeadWhereInput = ownerId
      ? { assignedUserId: ownerId }
      : {};
    const [calls, queue, counts, leads] = await Promise.all([
      this.pendingCalls(mine, now),
      this.leads.humanQueue(ownerId ? { assignedUserId: ownerId } : {}),
      this.prisma.lead.groupBy({
        by: ['stage'],
        where: { ...mine, stage: { notIn: CLOSED_STAGES } },
        _count: { _all: true },
      }),
      this.prisma.lead.findMany({
        where: { ...mine, stage: { in: TASK_STAGES } },
        include: LEAD_INCLUDE,
      }),
    ]);
    const events = leads.length
      ? await this.prisma.leadEvent.findMany({
          where: {
            leadId: { in: leads.map((l) => l.id) },
            type: { in: ['etapa', ADVISOR_CHECK_EVENT] },
          },
          orderBy: { createdAt: 'desc' },
          select: { leadId: true, type: true, detail: true, createdAt: true },
        })
      : [];
    const byLead = new Map<string, typeof events>();
    for (const e of events) {
      const list = byLead.get(e.leadId);
      if (list) list.push(e);
      else byLead.set(e.leadId, [e]);
    }

    const chats: WorkTask[] = queue.pending
      .filter((q) => !CLOSED_STAGES.includes(q.stage))
      .map((q) => ({
        key: `chat-${q.id}`,
        kind: 'RESPONDER',
        since: q.waitingSince ?? q.lastClientAt ?? now,
        leadId: q.id,
        refCode: q.refCode,
        stage: q.stage,
        name: q.displayName,
        property: q.property,
        advisor: q.assignedUser,
        appointment: null,
        callAt: null,
        message: q.handoff?.question || q.clientMessage,
        chatwootUrl: q.chatwootUrl,
        process: null,
      }));

    const stageTasks: WorkTask[] = [];
    const negotiations: WorkItem[] = [];
    for (const lead of leads) {
      const history = byLead.get(lead.id) ?? [];
      const stageSince =
        history.find(
          (e) =>
            e.type === 'etapa' &&
            (e.detail as { a?: string } | null)?.a === lead.stage,
        )?.createdAt ?? null;
      const task = leadTask(
        {
          stage: lead.stage,
          hasActiveAppointment: lead.appointments.length > 0,
          lastContactAt: lead.lastMessageAt ?? lead.firstContactAt,
          stageSince,
          lastCheckAt:
            history.find((e) => e.type === ADVISOR_CHECK_EVENT)?.createdAt ??
            null,
          processMovedAt: processMovedAt(lead.property?.saleProcess ?? null),
        },
        now,
      );
      const item = this.leadItem(lead, task?.since ?? stageSince ?? now);
      if (task) stageTasks.push({ ...item, kind: task.kind });
      if (lead.stage === LeadStage.NEGOCIACION) negotiations.push(item);
    }

    return {
      calls,
      chats,
      stageTasks,
      negotiations: negotiations.sort((a, b) => +a.since - +b.since),
      stageCounts: Object.fromEntries(
        counts.map((c) => [c.stage, c._count._all]),
      ),
    };
  }

  /** Llamadas prometidas a un cliente que nadie ha marcado como hechas. */
  private async pendingCalls(
    mine: Prisma.LeadWhereInput,
    now: Date,
  ): Promise<WorkTask[]> {
    const events = await this.prisma.leadEvent.findMany({
      where: {
        type: { in: [CALL_PROMISED_EVENT, CALL_DONE_EVENT] },
        createdAt: {
          gte: new Date(now.getTime() - CALL_REMINDER_DAYS * 86_400_000),
        },
        lead: { ...mine, stage: { notIn: CLOSED_STAGES } },
      },
      orderBy: { createdAt: 'desc' },
      include: { lead: { include: LEAD_INCLUDE } },
    });
    const seen = new Set<string>();
    const tasks: WorkTask[] = [];
    for (const e of events) {
      // Solo cuenta lo último de cada lead.
      if (seen.has(e.leadId)) continue;
      seen.add(e.leadId);
      if (e.type !== CALL_PROMISED_EVENT) continue;
      const detail = e.detail as { para?: string; motivo?: string } | null;
      tasks.push({
        ...this.leadItem(e.lead, e.createdAt),
        key: `llamada-${e.leadId}`,
        kind: 'LLAMAR',
        callAt: detail?.para ? new Date(detail.para) : e.createdAt,
        message: detail?.motivo ?? null,
      });
    }
    return tasks;
  }

  private leadItem(lead: LeadRow, since: Date): WorkItem {
    const property =
      lead.property && !lead.property.deletedAt ? lead.property : null;
    return {
      key: `lead-${lead.id}`,
      since,
      leadId: lead.id,
      refCode: lead.refCode,
      stage: lead.stage,
      name: this.leads.displayName(lead),
      property: property && {
        id: property.id,
        code: property.code,
        address: property.address,
      },
      advisor: lead.assignedUser,
      appointment: null,
      callAt: null,
      message: null,
      chatwootUrl: null,
      process:
        lead.stage === LeadStage.NEGOCIACION && property
          ? processSummary(property.saleProcess)
          : null,
    };
  }

  private appointmentItem(a: AppointmentRow): WorkItem {
    return {
      key: `cita-${a.id}`,
      since: a.endsAt,
      leadId: a.lead?.id ?? null,
      refCode: a.lead?.refCode ?? null,
      stage: a.lead?.stage ?? null,
      name: a.client
        ? `${a.client.firstName} ${a.client.lastName}`.trim()
        : a.lead
          ? this.leads.displayName(a.lead)
          : 'Sin cliente',
      property: a.property,
      advisor: a.assignedUser ?? a.lead?.assignedUser ?? null,
      appointment: {
        id: a.id,
        startsAt: a.startsAt,
        endsAt: a.endsAt,
        assignedUserId: a.assignedUserId,
      },
      callAt: null,
      message: null,
      chatwootUrl: null,
      process: null,
    };
  }
}
