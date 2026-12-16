import { Injectable, Logger } from '@nestjs/common';
import { calendar_v3 } from 'googleapis';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';

/**
 * Consulta de agenda del asesor (Polo): eventos de un día, filtrados por tipo y por asesor.
 * Portado desde el flujo n8n "Tool - Consultar Calendario" (y su formato de salida).
 */

// America/Guayaquil: UTC-5 sin horario de verano.
export const OFFSET_MIN = -5 * 60;
export const DAY_MS = 86400000;
const EC_LOCALE_OPTS: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Guayaquil',
};

export interface ListCalendarInput {
  fecha_texto?: string;
  tipo_evento?: string;
  telefono_asesor?: string;
  fecha_referencia?: string;
}

export const ecYmd = (ms: number) => new Date(ms + OFFSET_MIN * 60000).toISOString().slice(0, 10);
export const addDays = (ymd: string, n: number) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** Inicio del día en Ecuador, en milisegundos UTC. */
export const ecDayStartMs = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) - OFFSET_MIN * 60000;

/** Fecha objetivo calculada desde la referencia (nunca desde lo que escribe el modelo). */
export const resolveTargetDay = (texto: string | undefined, refMs: number): string => {
  const refYmd = ecYmd(refMs);
  const t = String(texto || 'hoy').toLowerCase().trim();

  if (t === 'ayer') return addDays(refYmd, -1);
  if (t === 'hoy') return refYmd;
  if (t === 'mañana' || t === 'manana') return addDays(refYmd, 1);
  if (t === 'pasado mañana' || t === 'pasado manana') return addDays(refYmd, 2);

  const match = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match && Number.isFinite(Date.parse(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`))) {
    // Más de 2 años antes del actual: se asume un error y se usa mañana.
    const yearDiff = Number(refYmd.slice(0, 4)) - Number(match[1]);
    return yearDiff >= 2 ? addDays(refYmd, 1) : `${match[1]}-${match[2]}-${match[3]}`;
  }
  return refYmd;
};

const hora = (ev: calendar_v3.Schema$Event) =>
  ev.start?.dateTime
    ? new Date(ev.start.dateTime).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Guayaquil' })
    : 'Todo el día';

@Injectable()
export class AdvisorCalendarService {
  private readonly logger = new Logger(AdvisorCalendarService.name);

  constructor(private readonly calendar: GoogleCalendarService) {}

  async listDay(input: ListCalendarInput) {
    const refParsed = input.fecha_referencia ? Date.parse(input.fecha_referencia) : NaN;
    const refMs = Number.isFinite(refParsed) ? refParsed : Date.now();
    const ymd = resolveTargetDay(input.fecha_texto, refMs);
    const dayStart = ecDayStartMs(ymd);
    const dayEnd = dayStart + DAY_MS - 1;
    const fechaTexto = new Date(dayStart + 5 * 3600000).toLocaleDateString('es-EC', EC_LOCALE_OPTS);

    const tipoFiltro = String(input.tipo_evento || 'todos').toLowerCase();
    const asesorPhone = String(input.telefono_asesor || '').trim();
    const etiqueta = tipoFiltro === 'todos' ? 'eventos' : `eventos de tipo "${tipoFiltro}"`;

    let items: calendar_v3.Schema$Event[];
    try {
      items = await this.calendar.listEvents(new Date(dayStart), new Date(dayEnd));
    } catch (error) {
      this.logger.warn(`No se pudo consultar el calendario: ${(error as Error).message}`);
      return {
        resultado: 'No pude consultar tu calendario en este momento. Intenta de nuevo en unos minutos.',
        motivo: 'agenda_no_disponible',
      };
    }

    const eventos: { start: number; hora: string; tipo: string; titulo: string; eventId: string }[] = [];
    for (const ev of items) {
      const summary = (ev.summary || '').toLowerCase();
      const desc = ev.description || '';

      // Los bloqueos internos no se muestran.
      if (summary.startsWith('[bloqueo]') || desc.includes('[BLOQUEO_CITAS]')) continue;

      const startRaw = ev.start?.dateTime || ev.start?.date;
      if (!startRaw) continue;
      const startMs = new Date(startRaw).getTime();
      if (startMs < dayStart || startMs > dayEnd) continue;

      if (asesorPhone) {
        const phone = desc.match(/\[tel_asesor:([^\]]+)\]/)?.[1].trim() ?? null;
        if (phone && phone !== asesorPhone) continue;
      }

      const tipo = desc.match(/\[tipo:([^\]]+)\]/i)?.[1].trim() ?? 'Evento';
      if (tipoFiltro !== 'todos' && tipo.toLowerCase() !== tipoFiltro) continue;

      eventos.push({
        start: ev.start?.dateTime ? new Date(ev.start.dateTime).getTime() : dayStart,
        hora: hora(ev),
        tipo,
        titulo: ev.summary || 'Sin título',
        eventId: ev.id || '',
      });
    }

    if (eventos.length === 0) {
      return { resultado: `Para el ${fechaTexto} no tienes ${etiqueta} registrados en tu calendario.` };
    }

    // Orden cronológico real (la hora en texto no ordena bien: "9:00" > "10:00").
    eventos.sort((a, b) => a.start - b.start);

    // El event_id va como etiqueta para que el agente pueda reprogramar; no se le muestra al cliente.
    const lineas = eventos.map((ev) => `- ${ev.hora} - ${ev.tipo}: ${ev.titulo} [event_id:${ev.eventId}]`);
    return { resultado: `Estos son tus ${etiqueta} para el ${fechaTexto}:\n\n${lineas.join('\n')}` };
  }
}
