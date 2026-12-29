import { Injectable, Logger } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import { PrismaService } from '../prisma/prisma.service';
import { AgentToolsService } from './agent-tools.service';
import {
  AppointmentGoogleSyncService,
  googleErrorText,
} from '../google-calendar/appointment-google-sync.service';
import type { ConversationClaims } from './conversation-token';
import { spokenSchedule, spokenWhen } from './spoken-when';

/**
 * Agenda de visitas para el asistente de WhatsApp.
 * Portado desde los flujos n8n BRE-T-CAL-01 (disponibilidad) y BRE-T-CAL-02 (agendar):
 * misma lógica de horarios, margen, anticipación y restricciones del cliente.
 *
 * La plataforma es la fuente de verdad: lo ocupado son las citas de la base de datos más, si responde,
 * Google Calendar (bloqueos y eventos del asesor). Si Google no responde, se agenda igual con la base de
 * datos y el evento lo crea después la sincronización programada (AppointmentGoogleSyncService).
 */

// America/Guayaquil: UTC-5 sin horario de verano.
const OFFSET_MIN = -5 * 60;

interface ClientPrefs {
  no_contact_until?: string;
  allowed_days?: number[];
  no_contact_windows?: { days?: number[]; from: string; to: string }[];
}

interface Rules {
  hours: Record<string, [string, string][]>;
  durMin: number;
  marginMin: number;
  minNoticeHours: number;
  nonWorking: Set<string>;
  prefs: ClientPrefs;
}

interface Busy {
  s: number;
  e: number;
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};
const ecToUtc = (ymd: string, hhmm: string) =>
  Date.parse(`${ymd}T00:00:00Z`) + (toMin(hhmm) - OFFSET_MIN) * 60000;
const ecParts = (ms: number) => {
  const d = new Date(ms + OFFSET_MIN * 60000);
  return {
    ymd: d.toISOString().slice(0, 10),
    dow: d.getUTCDay() || 7,
    min: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
};
/**
 * La visita entra completa en el horario de visitas de ese día y no cae en un día no laborable
 * (la misma regla con la que consultar_disponibilidad arma las opciones).
 */
export const withinVisitHours = (
  t: number,
  durMs: number,
  rules: { hours: Record<string, [string, string][]>; nonWorking: Set<string> },
): boolean => {
  const { ymd, dow } = ecParts(t);
  if (rules.nonWorking.has(ymd)) return false;
  return (rules.hours[String(dow)] ?? []).some(
    ([from, to]) => t >= ecToUtc(ymd, from) && t + durMs <= ecToUtc(ymd, to),
  );
};

/**
 * Inicio de la visita que manda el agente. Sin zona horaria ("2026-11-30T10:30:00") es hora de Ecuador: el agente
 * la arma con lo que leyó en el historial (que es solo texto, sin el campo inicio exacto de consultar_disponibilidad)
 * y el servidor la leería como UTC (05:30 en Ecuador). Con zona (Z o ±hh:mm) se respeta tal cual.
 */
export const parseVisitStart = (raw: string | null | undefined): number => {
  const s = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(s))
    return Date.parse(`${s}-05:00`);
  return Date.parse(s);
};

/** Lo que lee el cliente: "mañana a las 09:00 a. m.", "este sábado…" (nunca "viernes, 25 de diciembre"). */
const fmt = (ms: number) => spokenWhen(new Date(ms), new Date());

/** Un horario choca si la visita, con el margen de traslado antes y después, cruza algo ocupado. */
const clashes = (t: number, durMs: number, marginMs: number, busy: Busy[]) =>
  busy.some((b) => t - marginMs < b.e && t + durMs + marginMs > b.s);

const blockedByClient = (t: number, prefs: ClientPrefs) => {
  const p = ecParts(t);
  if (prefs.no_contact_until && p.ymd < prefs.no_contact_until) return true;
  if (
    Array.isArray(prefs.allowed_days) &&
    prefs.allowed_days.length &&
    !prefs.allowed_days.includes(p.dow)
  ) {
    return true;
  }
  return (prefs.no_contact_windows ?? []).some(
    (w) =>
      (w.days ?? []).includes(p.dow) &&
      p.min >= toMin(w.from) &&
      p.min < toMin(w.to),
  );
};

const NO_AGENDA_NOTE =
  'La agenda no está disponible en este momento. No inventes horarios: ofrece pasar con un asesor.';

type RawRules = {
  horario_visitas: unknown;
  duracion_min: number;
  margen_min: number;
  anticipacion_min_horas: number;
  dias_no_laborables: string[];
  restricciones_cliente: unknown;
};

import { DEFAULT_VISIT_HOURS } from '../lead-capture/utils/schedule';

@Injectable()
export class AgentCalendarService {
  private readonly logger = new Logger(AgentCalendarService.name);

  constructor(
    private readonly tools: AgentToolsService,
    private readonly calendar: GoogleCalendarService,
    private readonly prisma: PrismaService,
    private readonly googleSync: AppointmentGoogleSyncService,
  ) {}

  /** Hasta 3 opciones de visita en los próximos 8 días desde `dia` (o desde hoy). */
  async availability(claims: ConversationClaims, diaInput?: string) {
    try {
      const check = await this.tools.bookingCheck(claims);
      const rules = this.toRules(check.reglas_agenda);
      const raw = String(diaInput ?? '').slice(0, 10);
      const todayEc = new Date(Date.now() + OFFSET_MIN * 60000)
        .toISOString()
        .slice(0, 10);
      const dia =
        /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw >= todayEc ? raw : todayEc;

      const startUtc = Date.parse(`${dia}T00:00:00Z`) - OFFSET_MIN * 60000;
      const busy = await this.busyIntervals(
        new Date(startUtc),
        new Date(startUtc + 8 * 86400000),
      );

      const durMs = rules.durMin * 60000;
      const marginMs = rules.marginMin * 60000;
      const minStart = Date.now() + rules.minNoticeHours * 3600000;
      const opciones: { inicio: string; texto: string }[] = [];

      for (let i = 0; i < 8 && opciones.length < 3; i++) {
        const ymd = new Date(Date.parse(`${dia}T00:00:00Z`) + i * 86400000)
          .toISOString()
          .slice(0, 10);
        const dow = new Date(`${ymd}T12:00:00Z`).getUTCDay() || 7;
        if (rules.nonWorking.has(ymd)) continue;

        let perDay = 0;
        for (const [from, to] of rules.hours[String(dow)] ?? []) {
          for (
            let t = ecToUtc(ymd, from);
            t + durMs <= ecToUtc(ymd, to) && perDay < 2 && opciones.length < 3;
            t += 30 * 60000
          ) {
            if (
              t < minStart ||
              blockedByClient(t, rules.prefs) ||
              clashes(t, durMs, marginMs, busy)
            )
              continue;
            opciones.push({ inicio: new Date(t).toISOString(), texto: fmt(t) });
            perDay++;
            t += 120 * 60000; // separa las opciones del mismo día
          }
        }
      }

      return opciones.length
        ? {
            horarios: spokenSchedule(
              opciones.map((o) => new Date(o.inicio)),
              new Date(),
            ),
            opciones,
            nota: 'Ofrece SOLO estos horarios: copia las líneas de "horarios" tal cual, cada una en su línea (un día por línea con sus horas juntas, sin repetir el día ni agregar la fecha). "opciones" es solo para agendar: usa su campo inicio exacto.',
          }
        : {
            opciones: [],
            nota: 'No hay horarios libres en los próximos días con las reglas de agenda. No inventes horarios: ofrece pasar con un asesor.',
          };
    } catch (error) {
      // Solo llega aquí un fallo de la propia plataforma: Google ya no corta la disponibilidad (ver busyIntervals).
      this.logger.warn(
        `Disponibilidad no disponible: ${googleErrorText(error)}`,
      );
      return {
        opciones: [],
        motivo: 'agenda_no_disponible',
        nota: NO_AGENDA_NOTE,
      };
    }
  }

  /** Revalida el horario, confirma que siga libre, crea el evento y registra la cita. */
  async book(
    claims: ConversationClaims,
    input: { inicio: string; codigo?: string },
  ) {
    const check = await this.tools.bookingCheck(claims);
    if (!check.listo) {
      return {
        ok: false,
        motivo: 'faltan_datos',
        faltan: check.faltan.join(', '),
        nota: 'Pide con amabilidad lo que falta antes de agendar.',
      };
    }

    const rules = this.toRules(check.reglas_agenda);
    const t = parseVisitStart(input.inicio);
    const durMs = rules.durMin * 60000;
    const marginMs = rules.marginMin * 60000;
    const valid =
      Number.isFinite(t) &&
      t >= Date.now() + rules.minNoticeHours * 3600000 &&
      withinVisitHours(t, durMs, rules) &&
      !blockedByClient(t, rules.prefs);
    if (!valid) {
      return {
        ok: false,
        motivo: 'horario_no_valido',
        nota: 'Ese horario no cumple las reglas de agenda. Vuelve a usar consultar_disponibilidad y ofrece sus opciones.',
      };
    }

    const busy = await this.busyIntervals(
      new Date(t - marginMs),
      new Date(t + durMs + marginMs),
    );
    if (clashes(t, durMs, marginMs, busy)) {
      return {
        ok: false,
        motivo: 'horario_ocupado',
        nota: 'Ese horario se acaba de ocupar. Discúlpate con naturalidad y vuelve a usar consultar_disponibilidad.',
      };
    }

    // El código que manda el agente puede venir vacío o mal escrito (p. ej. el sector en vez del código):
    // entonces vale la propiedad de interés del lead. Un código que no existe nunca llega a la cita.
    const p = await this.resolveProperty([
      input.codigo,
      check.propiedad_interes,
    ]);
    if (p && 'estado' in p && p.estado !== 'disponible') {
      return {
        ok: false,
        motivo: 'propiedad_no_disponible',
        nota: 'Esa propiedad ya no está disponible (vendida o en negociación): díselo al cliente y ofrécele buscar otra parecida.',
      };
    }
    const code = p?.codigo || 'por confirmar';

    // 1) La cita se registra en la plataforma (fuente de verdad), sin depender de Google.
    const { appointmentId } = await this.tools.registerAppointment(claims, {
      googleEventId: null,
      startsAt: new Date(t).toISOString(),
      endsAt: new Date(t + durMs).toISOString(),
      propertyCode: code === 'por confirmar' ? undefined : code,
    });

    // 2) El evento de Google se intenta ahora; si Google no responde, queda pendiente y se crea después.
    await this.googleSync.sync(appointmentId);

    return {
      ok: true,
      cita: { cuando: fmt(t), propiedad: code },
      nota: 'Confirma la cita con calidez usando exactamente este día y hora. No uses pasar_a_vendedor: el equipo ya fue avisado y tú sigues atendiendo por si pregunta por otra propiedad.',
    };
  }

  /** La primera propiedad que exista entre los códigos dados (puede ya no estar disponible: ver estado). */
  private async resolveProperty(codes: (string | null | undefined)[]) {
    for (const raw of new Set(
      codes.map((c) => String(c ?? '').trim()).filter(Boolean),
    )) {
      const property = await this.tools.propertyDetail(raw);
      if ('codigo' in property && property.codigo) return property;
    }
    return null;
  }

  private toRules(raw: RawRules): Rules {
    return {
      hours:
        (raw.horario_visitas as Record<string, [string, string][]> | null) ??
        DEFAULT_VISIT_HOURS,
      durMin: raw.duracion_min || 40,
      marginMin: raw.margen_min ?? 40,
      minNoticeHours: raw.anticipacion_min_horas ?? 2,
      nonWorking: new Set(raw.dias_no_laborables ?? []),
      prefs: (raw.restricciones_cliente as ClientPrefs | null) ?? {},
    };
  }

  /**
   * Lo ocupado: las citas vigentes de la plataforma (incluidas las que aún no llegan a Google) más lo que
   * diga Google Calendar. Si Google no responde, se sigue solo con la base de datos.
   */
  private async busyIntervals(timeMin: Date, timeMax: Date): Promise<Busy[]> {
    const appointments = await this.prisma.appointment.findMany({
      where: {
        status: {
          in: [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA],
        },
        startsAt: { lt: timeMax },
        endsAt: { gt: timeMin },
      },
      select: { startsAt: true, endsAt: true },
    });
    const busy: Busy[] = appointments.map((a) => ({
      s: a.startsAt.getTime(),
      e: a.endsAt.getTime(),
    }));
    try {
      const intervals = await this.calendar.freeBusy(timeMin, timeMax);
      busy.push(
        ...intervals.map((b) => ({
          s: Date.parse(b.start),
          e: Date.parse(b.end),
        })),
      );
    } catch (error) {
      this.logger.warn(
        `Google Calendar no respondió; disponibilidad solo con las citas de la plataforma: ${googleErrorText(error)}`,
      );
    }
    return busy;
  }
}
