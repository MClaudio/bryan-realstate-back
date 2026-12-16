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
var AdvisorCalendarService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdvisorCalendarService = exports.resolveTargetDay = exports.ecDayStartMs = exports.addDays = exports.ecYmd = exports.DAY_MS = exports.OFFSET_MIN = void 0;
const common_1 = require("@nestjs/common");
const google_calendar_service_1 = require("../google-calendar/google-calendar.service");
exports.OFFSET_MIN = -5 * 60;
exports.DAY_MS = 86400000;
const EC_LOCALE_OPTS = {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Guayaquil',
};
const ecYmd = (ms) => new Date(ms + exports.OFFSET_MIN * 60000).toISOString().slice(0, 10);
exports.ecYmd = ecYmd;
const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * exports.DAY_MS).toISOString().slice(0, 10);
exports.addDays = addDays;
const ecDayStartMs = (ymd) => Date.parse(`${ymd}T00:00:00Z`) - exports.OFFSET_MIN * 60000;
exports.ecDayStartMs = ecDayStartMs;
const resolveTargetDay = (texto, refMs) => {
    const refYmd = (0, exports.ecYmd)(refMs);
    const t = String(texto || 'hoy').toLowerCase().trim();
    if (t === 'ayer')
        return (0, exports.addDays)(refYmd, -1);
    if (t === 'hoy')
        return refYmd;
    if (t === 'mañana' || t === 'manana')
        return (0, exports.addDays)(refYmd, 1);
    if (t === 'pasado mañana' || t === 'pasado manana')
        return (0, exports.addDays)(refYmd, 2);
    const match = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match && Number.isFinite(Date.parse(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`))) {
        const yearDiff = Number(refYmd.slice(0, 4)) - Number(match[1]);
        return yearDiff >= 2 ? (0, exports.addDays)(refYmd, 1) : `${match[1]}-${match[2]}-${match[3]}`;
    }
    return refYmd;
};
exports.resolveTargetDay = resolveTargetDay;
const hora = (ev) => ev.start?.dateTime
    ? new Date(ev.start.dateTime).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Guayaquil' })
    : 'Todo el día';
let AdvisorCalendarService = AdvisorCalendarService_1 = class AdvisorCalendarService {
    calendar;
    logger = new common_1.Logger(AdvisorCalendarService_1.name);
    constructor(calendar) {
        this.calendar = calendar;
    }
    async listDay(input) {
        const refParsed = input.fecha_referencia ? Date.parse(input.fecha_referencia) : NaN;
        const refMs = Number.isFinite(refParsed) ? refParsed : Date.now();
        const ymd = (0, exports.resolveTargetDay)(input.fecha_texto, refMs);
        const dayStart = (0, exports.ecDayStartMs)(ymd);
        const dayEnd = dayStart + exports.DAY_MS - 1;
        const fechaTexto = new Date(dayStart + 5 * 3600000).toLocaleDateString('es-EC', EC_LOCALE_OPTS);
        const tipoFiltro = String(input.tipo_evento || 'todos').toLowerCase();
        const asesorPhone = String(input.telefono_asesor || '').trim();
        const etiqueta = tipoFiltro === 'todos' ? 'eventos' : `eventos de tipo "${tipoFiltro}"`;
        let items;
        try {
            items = await this.calendar.listEvents(new Date(dayStart), new Date(dayEnd));
        }
        catch (error) {
            this.logger.warn(`No se pudo consultar el calendario: ${error.message}`);
            return {
                resultado: 'No pude consultar tu calendario en este momento. Intenta de nuevo en unos minutos.',
                motivo: 'agenda_no_disponible',
            };
        }
        const eventos = [];
        for (const ev of items) {
            const summary = (ev.summary || '').toLowerCase();
            const desc = ev.description || '';
            if (summary.startsWith('[bloqueo]') || desc.includes('[BLOQUEO_CITAS]'))
                continue;
            const startRaw = ev.start?.dateTime || ev.start?.date;
            if (!startRaw)
                continue;
            const startMs = new Date(startRaw).getTime();
            if (startMs < dayStart || startMs > dayEnd)
                continue;
            if (asesorPhone) {
                const phone = desc.match(/\[tel_asesor:([^\]]+)\]/)?.[1].trim() ?? null;
                if (phone && phone !== asesorPhone)
                    continue;
            }
            const tipo = desc.match(/\[tipo:([^\]]+)\]/i)?.[1].trim() ?? 'Evento';
            if (tipoFiltro !== 'todos' && tipo.toLowerCase() !== tipoFiltro)
                continue;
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
        eventos.sort((a, b) => a.start - b.start);
        const lineas = eventos.map((ev) => `- ${ev.hora} - ${ev.tipo}: ${ev.titulo} [event_id:${ev.eventId}]`);
        return { resultado: `Estos son tus ${etiqueta} para el ${fechaTexto}:\n\n${lineas.join('\n')}` };
    }
};
exports.AdvisorCalendarService = AdvisorCalendarService;
exports.AdvisorCalendarService = AdvisorCalendarService = AdvisorCalendarService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [google_calendar_service_1.GoogleCalendarService])
], AdvisorCalendarService);
//# sourceMappingURL=advisor-calendar.service.js.map