"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var AdvisorCalendarToolService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdvisorCalendarToolService = void 0;
const common_1 = require("@nestjs/common");
const google_calendar_service_1 = require("../google-calendar/google-calendar.service");
const advisor_calendar_service_1 = require("./advisor-calendar.service");
const NO_CALENDAR_NOTE = 'No pude acceder a tu calendario en este momento. Intenta de nuevo en unos minutos.';
const SIN_CONFLICTO_TIPOS = ['llamada', 'trámite', 'tramite'];
const RESTRINGIDO_TIPOS = ['cita', 'reunión', 'reunion'];
const ecMinutes = (ms) => {
    const d = new Date(ms + advisor_calendar_service_1.OFFSET_MIN * 60000);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const ecAt = (ymd, minutes) => (0, advisor_calendar_service_1.ecDayStartMs)(ymd) + minutes * 60000;
const hhmmToMin = (s) => {
    const m = String(s ?? '').trim().match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const hm = (ms) => {
    const min = ecMinutes(ms);
    return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
};
const fechaLarga = (ms) => new Date(ms).toLocaleDateString('es-EC', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Guayaquil',
});
const fechaCorta = (ms) => `${new Date(ms).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Guayaquil' })}, ${hm(ms)}`;
const parseEc = (raw) => {
    const s = String(raw ?? '').trim();
    if (!s)
        return NaN;
    if (/(Z|[+-]\d{2}:?\d{2})$/i.test(s))
        return Date.parse(s);
    const match = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    if (!match)
        return NaN;
    return ecAt(match[1], Number(match[2]) * 60 + Number(match[3]));
};
let AdvisorCalendarToolService = AdvisorCalendarToolService_1 = class AdvisorCalendarToolService {
    calendar;
    logger = new common_1.Logger(AdvisorCalendarToolService_1.name);
    constructor(calendar) {
        this.calendar = calendar;
    }
    async run(input) {
        const modo = String(input.modo || 'agendar').toLowerCase();
        const refParsed = input.fecha_referencia ? Date.parse(input.fecha_referencia) : NaN;
        const refMs = Number.isFinite(refParsed) ? refParsed : Date.now();
        if (modo === 'eliminar')
            return this.eliminar(input.event_id);
        if (modo === 'listar')
            return this.listar(input, refMs);
        return this.agendarOConsultar(input, refMs, modo);
    }
    async eliminar(eventId) {
        const id = String(eventId ?? '').trim();
        if (!id)
            return { resultado: 'Falta el event_id del evento a eliminar.' };
        try {
            const result = await this.calendar.deleteEvent(id);
            return {
                resultado: result.alreadyGone
                    ? 'El evento ya no existe en el calendario.'
                    : '🗑️ El evento ha sido eliminado correctamente del calendario.',
            };
        }
        catch (error) {
            this.logger.warn(`No se pudo eliminar el evento: ${error.message}`);
            return { resultado: NO_CALENDAR_NOTE };
        }
    }
    async listar(input, refMs) {
        const refYmd = (0, advisor_calendar_service_1.ecYmd)(refMs);
        const raw = parseEc(input.fecha_inicio);
        const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(input.fecha_inicio ?? '').trim())
            ? String(input.fecha_inicio).trim()
            : null;
        let ymd;
        if (dateOnly)
            ymd = dateOnly;
        else if (!Number.isFinite(raw))
            ymd = (0, advisor_calendar_service_1.addDays)(refYmd, 1);
        else {
            const y = Number((0, advisor_calendar_service_1.ecYmd)(raw).slice(0, 4));
            const mo = Number((0, advisor_calendar_service_1.ecYmd)(raw).slice(5, 7));
            const ry = Number(refYmd.slice(0, 4));
            const rm = Number(refYmd.slice(5, 7));
            ymd = y < ry || (y === ry && mo < rm && Math.abs(mo - rm) > 1) ? (0, advisor_calendar_service_1.addDays)(refYmd, 1) : (0, advisor_calendar_service_1.ecYmd)(raw);
        }
        const dayStart = (0, advisor_calendar_service_1.ecDayStartMs)(ymd);
        const dayEnd = dayStart + advisor_calendar_service_1.DAY_MS - 1;
        const tipoFiltro = String(input.tipo_evento || 'todos').toLowerCase();
        const asesor = String(input.telefono_asesor ?? '').trim();
        const etiqueta = tipoFiltro === 'todos' ? 'eventos' : `eventos de tipo ${tipoFiltro}`;
        const fechaTexto = fechaLarga(ecAt(ymd, 720));
        let items;
        try {
            items = await this.calendar.listEvents(new Date(dayStart), new Date(dayEnd));
        }
        catch (error) {
            this.logger.warn(`No se pudo listar el calendario: ${error.message}`);
            return { resultado: NO_CALENDAR_NOTE };
        }
        const eventos = [];
        for (const ev of items) {
            const desc = ev.description || '';
            const startRaw = ev.start?.dateTime || ev.start?.date;
            if (!startRaw)
                continue;
            const startMs = new Date(startRaw).getTime();
            if (startMs < dayStart || startMs > dayEnd)
                continue;
            if (asesor) {
                const phone = desc.match(/\[tel_asesor:([^\]]+)\]/)?.[1].trim() ?? '';
                if (phone !== asesor)
                    continue;
            }
            const tipo = desc.match(/\[tipo:([^\]]+)\]/i)?.[1].trim() ?? 'Evento';
            if (tipoFiltro !== 'todos' && tipo.toLowerCase() !== tipoFiltro)
                continue;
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
    async agendarOConsultar(input, refMs, modo) {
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
        if (bIni !== null && bFin !== null && RESTRINGIDO_TIPOS.includes(tipoLower)) {
            const m = ecMinutes(start);
            if (m >= bIni && m < bFin) {
                return {
                    resultado: `⛔ El horario solicitado (${hm(start)}) cae dentro del bloque restringido de ${bIniTxt} a ${bFinTxt}. Por favor elige un horario fuera de ese rango.`,
                };
            }
        }
        if (requiereVerificacion) {
            let busy;
            try {
                busy = await this.busyIntervals(new Date(start - margenMin * 60000), new Date(start + 12 * 3600000));
            }
            catch (error) {
                this.logger.warn(`No se pudo consultar disponibilidad: ${error.message}`);
                return { resultado: NO_CALENDAR_NOTE };
            }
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
        let created;
        try {
            created = await this.calendar.createEvent({
                summary: titulo,
                description: descripcion,
                start: new Date(start),
                end: new Date(end),
                attendees: input.email_invitado ? [String(input.email_invitado)] : undefined,
            });
            if (!SIN_CONFLICTO_TIPOS.includes(tipoLower) && bIni !== null && bFin !== null) {
                const ymd = (0, advisor_calendar_service_1.ecYmd)(start);
                await this.calendar.createEvent({
                    summary: '[BLOQUEO] Sin citas en este rango',
                    description: `[BLOQUEO_CITAS] Bloqueo de citas definido por el asesor.\n[asesor:${String(input.telefono_asesor ?? '')}]\n[rango:${bIniTxt}-${bFinTxt}]`,
                    start: new Date(ecAt(ymd, bIni)),
                    end: new Date(ecAt(ymd, bFin)),
                });
            }
        }
        catch (error) {
            this.logger.warn(`No se pudo crear el evento: ${error.message}`);
            return { resultado: NO_CALENDAR_NOTE };
        }
        return {
            resultado: `✅ Evento creado: '${titulo}'\n📅 Fecha: ${fechaCorta(start)}\n🔗 Link: ${created.htmlLink ?? ''}`,
        };
    }
    normalizeStart(raw, refMs) {
        const dtRaw = parseEc(raw);
        if (!Number.isFinite(dtRaw))
            return null;
        const refYmd = (0, advisor_calendar_service_1.ecYmd)(refMs);
        const rawMin = ecMinutes(dtRaw);
        let dt = dtRaw;
        if (Number((0, advisor_calendar_service_1.ecYmd)(dtRaw).slice(0, 4)) < Number(refYmd.slice(0, 4))) {
            dt = ecAt((0, advisor_calendar_service_1.addDays)(refYmd, 1), rawMin);
        }
        if (dt < refMs) {
            dt = ecAt((0, advisor_calendar_service_1.addDays)(refYmd, 1), rawMin);
        }
        return dt;
    }
    async busyIntervals(timeMin, timeMax) {
        const intervals = await this.calendar.freeBusy(timeMin, timeMax);
        return intervals.map((b) => ({ s: Date.parse(b.start), e: Date.parse(b.end) }));
    }
};
exports.AdvisorCalendarToolService = AdvisorCalendarToolService;
exports.AdvisorCalendarToolService = AdvisorCalendarToolService = AdvisorCalendarToolService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [google_calendar_service_1.GoogleCalendarService])
], AdvisorCalendarToolService);
//# sourceMappingURL=advisor-calendar-tool.service.js.map