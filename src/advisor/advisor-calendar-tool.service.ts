import { Injectable, Logger } from '@nestjs/common';
import { calendar_v3 } from 'googleapis';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import { DAY_MS, OFFSET_MIN, addDays, ecDayStartMs, ecYmd } from './advisor-calendar.service';

/**
 * Herramienta "Calendario" del asesor (Polo): modos agendar, consultar, listar y eliminar.
 * Portada desde el flujo n8n "Tool - Calendario". Un solo endpoint recibe los mismos parámetros.
 */

export interface CalendarToolInput {
  modo?: string;
  titulo?: string;
  fecha_inicio?: string;
  tipo_evento?: string;
  duracion_minutos?: number | null;
  descripcion?: string;
  email_invitado?: string;
  telefono_asesor?: string;
  margen_minutos?: number | null;
  hora_bloqueo_inicio?: string;
  hora_bloqueo_fin?: string;
  fecha_referencia?: string;
  nombre_asesor?: string;
  nombre_cliente_cita?: string;
  telefono_cliente_cita?: string;
  event_id?: string;
}

interface Busy {
  s: number;
  e: number;
}

const NO_CALENDAR_NOTE = 'No pude acceder a tu calendario en este momento. Intenta de nuevo en unos minutos.';
const SIN_CONFLICTO_TIPOS = ['llamada', 'trámite', 'tramite'];
const RESTRINGIDO_TIPOS = ['cita', 'reunión', 'reunion'];

/** Minutos desde medianoche en Ecuador. */
const ecMinutes = (ms: number) => {
  const d = new Date(ms + OFFSET_MIN * 60000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
/** Instante de un día (YYYY-MM-DD) a una hora de Ecuador expresada en minutos. */
const ecAt = (ymd: string, minutes: number) => ecDayStartMs(ymd) + minutes * 60000;
const hhmmToMin = (s?: string | null) => {
  const m = String(s ?? '').trim().match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const hm = (ms: number) => {
  const min = ecMinutes(ms);
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
};
const fechaLarga = (ms: number) =>
  new Date(ms).toLocaleDateString('es-EC', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Guayaquil',
  });
const fechaCorta = (ms: number) =>
  `${new Date(ms).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Guayaquil' })}, ${hm(ms)}`;

/**
 * Interpreta la fecha de la herramienta como hora de Ecuador salvo que traiga desfase explícito.
 * Devuelve NaN si falta la hora (solo fecha).
 */
const parseEc = (raw?: string): number => {
  const s = String(raw ?? '').trim();
  if (!s) return NaN;
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) return Date.parse(s);
  const match = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!match) return NaN;
  return ecAt(match[1], Number(match[2]) * 60 + Number(match[3]));
};

@Injectable()
export class AdvisorCalendarToolService {
  private readonly logger = new Logger(AdvisorCalendarToolService.name);

  constructor(private readonly calendar: GoogleCalendarService) {}

  async run(input: CalendarToolInput): Promise<{ resultado: string }> {
    const modo = String(input.modo || 'agendar').toLowerCase();
    const refParsed = input.fecha_referencia ? Date.parse(input.fecha_referencia) : NaN;
    const refMs = Number.isFinite(refParsed) ? refParsed : Date.now();

    if (modo === 'eliminar') return this.eliminar(input.event_id);
    if (modo === 'listar') return this.listar(input, refMs);
    return this.agendarOConsultar(input, refMs, modo);
  }

  private async eliminar(eventId?: string) {
    const id = String(eventId ?? '').trim();
    if (!id) return { resultado: 'Falta el event_id del evento a eliminar.' };
    try {
      const result = await this.calendar.deleteEvent(id);
      return {
        resultado: result.alreadyGone
          ? 'El evento ya no existe en el calendario.'
          : '🗑️ El evento ha sido eliminado correctamente del calendario.',
      };
    } catch (error) {
      this.logger.warn(`No se pudo eliminar el evento: ${(error as Error).message}`);
      return { resultado: NO_CALENDAR_NOTE };
    }
  }

  private async listar(input: CalendarToolInput, refMs: number) {
    // Fecha objetivo: misma regla que el flujo original (nunca viene del modelo).
    const refYmd = ecYmd(refMs);
    const raw = parseEc(input.fecha_inicio);
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(input.fecha_inicio ?? '').trim())
      ? String(input.fecha_inicio).trim()
      : null;
    let ymd: string;
    if (dateOnly) ymd = dateOnly;
    else if (!Number.isFinite(raw)) ymd = addDays(refYmd, 1);
    else {
      const y = Number(ecYmd(raw).slice(0, 4));
      const mo = Number(ecYmd(raw).slice(5, 7));
      const ry = Number(refYmd.slice(0, 4));
      const rm = Number(refYmd.slice(5, 7));
      ymd = y < ry || (y === ry && mo < rm && Math.abs(mo - rm) > 1) ? addDays(refYmd, 1) : ecYmd(raw);
    }

    const dayStart = ecDayStartMs(ymd);
    const dayEnd = dayStart + DAY_MS - 1;
    const tipoFiltro = String(input.tipo_evento || 'todos').toLowerCase();
    const asesor = String(input.telefono_asesor ?? '').trim();
    const etiqueta = tipoFiltro === 'todos' ? 'eventos' : `eventos de tipo ${tipoFiltro}`;
    const fechaTexto = fechaLarga(ecAt(ymd, 720));

    let items: calendar_v3.Schema$Event[];
    try {
      items = await this.calendar.listEvents(new Date(dayStart), new Date(dayEnd));
    } catch (error) {
      this.logger.warn(`No se pudo listar el calendario: ${(error as Error).message}`);
      return { resultado: NO_CALENDAR_NOTE };
    }

    const eventos: { start: number; linea: string }[] = [];
    for (const ev of items) {
      const desc = ev.description || '';
      const startRaw = ev.start?.dateTime || ev.start?.date;
      if (!startRaw) continue;
      const startMs = new Date(startRaw).getTime();
      if (startMs < dayStart || startMs > dayEnd) continue;

      // Aquí los eventos sin etiqueta de asesor se excluyen (a diferencia de Consultar Calendario).
      if (asesor) {
        const phone = desc.match(/\[tel_asesor:([^\]]+)\]/)?.[1].trim() ?? '';
        if (phone !== asesor) continue;
      }

      const tipo = desc.match(/\[tipo:([^\]]+)\]/i)?.[1].trim() ?? 'Evento';
      if (tipoFiltro !== 'todos' && tipo.toLowerCase() !== tipoFiltro) continue;

      const hora = ev.start?.dateTime
        ? new Date(ev.start.dateTime).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Guayaquil' })
        : 'Todo el día';
      eventos.push({ start: startMs, linea: `- ${hora} - ${tipo}: ${ev.summary || 'Sin título'}` });
    }

    if (eventos.length === 0) {
      return { resultado: `Para el ${fechaTexto} no tienes ${etiqueta} registrados en tu calendario.` };
    }
    eventos.sort((a, b) => a.start - b.start);
    return { resultado: `Estos son tus ${etiqueta} para el ${fechaTexto}:\n\n${eventos.map((e) => e.linea).join('\n')}` };
  }

  private async agendarOConsultar(input: CalendarToolInput, refMs: number, modo: string) {
    const titulo = String(input.titulo ?? '').trim();
    const tipo = String(input.tipo_evento ?? '').trim() || 'Cita';
    const tipoLower = tipo.toLowerCase();
    const durMin = Number(input.duracion_minutos) || 40;
    const margenMin = input.margen_minutos != null ? Number(input.margen_minutos) : 40;
    const bIniTxt = String(input.hora_bloqueo_inicio ?? '').trim();
    const bFinTxt = String(input.hora_bloqueo_fin ?? '').trim();
    const bIni = hhmmToMin(bIniTxt);
    const bFin = hhmmToMin(bFinTxt);

    if (modo !== 'consultar' && !titulo) {
      return { resultado: 'Falta el título de la cita. Pregunta al asesor cómo se llama el evento antes de agendar.' };
    }

    const start = this.normalizeStart(input.fecha_inicio, refMs);
    if (start === null) {
      return { resultado: 'Indica la fecha y la hora del evento (por ejemplo, 2026-11-12T15:00).' };
    }
    const end = start + durMin * 60000;
    const requiereVerificacion = !SIN_CONFLICTO_TIPOS.includes(tipoLower);

    // Franja restringida por el asesor: solo aplica a citas y reuniones.
    if (bIni !== null && bFin !== null && RESTRINGIDO_TIPOS.includes(tipoLower)) {
      const m = ecMinutes(start);
      if (m >= bIni && m < bFin) {
        return {
          resultado: `⛔ El horario solicitado (${hm(start)}) cae dentro del bloque restringido de ${bIniTxt} a ${bFinTxt}. Por favor elige un horario fuera de ese rango.`,
        };
      }
    }

    if (requiereVerificacion) {
      let busy: Busy[];
      try {
        busy = await this.busyIntervals(new Date(start - margenMin * 60000), new Date(start + 12 * 3600000));
      } catch (error) {
        this.logger.warn(`No se pudo consultar disponibilidad: ${(error as Error).message}`);
        return { resultado: NO_CALENDAR_NOTE };
      }

      // Solo cuenta el solapamiento real con la duración de la cita (así lo hace el flujo original).
      const hard = busy.filter((b) => b.s < end && b.e > start).sort((a, b) => a.s - b.s);
      if (hard.length > 0) {
        const latestEnd = Math.max(...hard.map((b) => b.e));
        const proximo = latestEnd + margenMin * 60000;
        return {
          resultado: `⚠️ Ya hay un evento agendado el ${fechaLarga(hard[0].s)} de ${hm(hard[0].s)} a ${hm(hard[0].e)}.\n\n⏰ La siguiente hora disponible es a las ${hm(proximo)}.\n\n¿Deseas agendar a las ${hm(proximo)} en su lugar?`,
        };
      }
    }

    if (modo === 'consultar') {
      return { resultado: `✅ El horario solicitado está disponible para una ${tipo} el ${fechaCorta(start)}.` };
    }

    const descripcion = [
      String(input.descripcion ?? '').trim(),
      String(input.nombre_asesor ?? '').trim() && `[asesor:${String(input.nombre_asesor).trim()}]`,
      String(input.telefono_asesor ?? '').trim() && `[tel_asesor:${String(input.telefono_asesor).trim()}]`,
      String(input.nombre_cliente_cita ?? '').trim() && `[cliente:${String(input.nombre_cliente_cita).trim()}]`,
      String(input.telefono_cliente_cita ?? '').trim() && `[numero:${String(input.telefono_cliente_cita).trim()}]`,
      `[tipo:${tipo}]`,
    ]
      .filter(Boolean)
      .join('\n');

    let created: { id: string; htmlLink: string | null };
    try {
      created = await this.calendar.createEvent({
        summary: titulo,
        description: descripcion,
        start: new Date(start),
        end: new Date(end),
        attendees: input.email_invitado ? [String(input.email_invitado)] : undefined,
      });

      // Franja bloqueada por el asesor: se crea un bloque de "sin citas" en ese rango del mismo día.
      if (!SIN_CONFLICTO_TIPOS.includes(tipoLower) && bIni !== null && bFin !== null) {
        const ymd = ecYmd(start);
        await this.calendar.createEvent({
          summary: '[BLOQUEO] Sin citas en este rango',
          description: `[BLOQUEO_CITAS] Bloqueo de citas definido por el asesor.\n[asesor:${String(input.telefono_asesor ?? '')}]\n[rango:${bIniTxt}-${bFinTxt}]`,
          start: new Date(ecAt(ymd, bIni)),
          end: new Date(ecAt(ymd, bFin)),
        });
      }
    } catch (error) {
      this.logger.warn(`No se pudo crear el evento: ${(error as Error).message}`);
      return { resultado: NO_CALENDAR_NOTE };
    }

    return {
      resultado: `✅ Evento creado: '${titulo}'\n📅 Fecha: ${fechaCorta(start)}\n🔗 Link: ${created.htmlLink ?? ''}`,
    };
  }

  /** Igual que el flujo original: si el año es anterior o la fecha ya pasó, se pasa a mañana con la misma hora. */
  private normalizeStart(raw: string | undefined, refMs: number): number | null {
    const dtRaw = parseEc(raw);
    if (!Number.isFinite(dtRaw)) return null;

    const refYmd = ecYmd(refMs);
    const rawMin = ecMinutes(dtRaw);
    let dt = dtRaw;
    if (Number(ecYmd(dtRaw).slice(0, 4)) < Number(refYmd.slice(0, 4))) {
      dt = ecAt(addDays(refYmd, 1), rawMin);
    }
    if (dt < refMs) {
      dt = ecAt(addDays(refYmd, 1), rawMin);
    }
    return dt;
  }

  private async busyIntervals(timeMin: Date, timeMax: Date): Promise<Busy[]> {
    const intervals = await this.calendar.freeBusy(timeMin, timeMax);
    return intervals.map((b) => ({ s: Date.parse(b.start), e: Date.parse(b.end) }));
  }
}
