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
var AgentCalendarService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentCalendarService = exports.parseVisitStart = exports.withinVisitHours = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const google_calendar_service_1 = require("../google-calendar/google-calendar.service");
const prisma_service_1 = require("../prisma/prisma.service");
const agent_tools_service_1 = require("./agent-tools.service");
const appointment_google_sync_service_1 = require("../google-calendar/appointment-google-sync.service");
const OFFSET_MIN = -5 * 60;
const DEFAULT_HOURS = {
    '1': [['09:00', '17:00']],
    '2': [['09:00', '17:00']],
    '3': [['09:00', '17:00']],
    '4': [['09:00', '17:00']],
    '5': [['09:00', '17:00']],
    '6': [['09:00', '13:00']],
};
const toMin = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + (m || 0);
};
const ecToUtc = (ymd, hhmm) => Date.parse(`${ymd}T00:00:00Z`) + (toMin(hhmm) - OFFSET_MIN) * 60000;
const ecParts = (ms) => {
    const d = new Date(ms + OFFSET_MIN * 60000);
    return {
        ymd: d.toISOString().slice(0, 10),
        dow: d.getUTCDay() || 7,
        min: d.getUTCHours() * 60 + d.getUTCMinutes(),
    };
};
const withinVisitHours = (t, durMs, rules) => {
    const { ymd, dow } = ecParts(t);
    if (rules.nonWorking.has(ymd))
        return false;
    return (rules.hours[String(dow)] ?? []).some(([from, to]) => t >= ecToUtc(ymd, from) && t + durMs <= ecToUtc(ymd, to));
};
exports.withinVisitHours = withinVisitHours;
const parseVisitStart = (raw) => {
    const s = String(raw ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(s))
        return Date.parse(`${s}-05:00`);
    return Date.parse(s);
};
exports.parseVisitStart = parseVisitStart;
const fmt = (ms) => new Date(ms).toLocaleString('es-EC', {
    timeZone: 'America/Guayaquil',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
});
const clashes = (t, durMs, marginMs, busy) => busy.some((b) => t - marginMs < b.e && t + durMs + marginMs > b.s);
const blockedByClient = (t, prefs) => {
    const p = ecParts(t);
    if (prefs.no_contact_until && p.ymd < prefs.no_contact_until)
        return true;
    if (Array.isArray(prefs.allowed_days) &&
        prefs.allowed_days.length &&
        !prefs.allowed_days.includes(p.dow)) {
        return true;
    }
    return (prefs.no_contact_windows ?? []).some((w) => (w.days ?? []).includes(p.dow) &&
        p.min >= toMin(w.from) &&
        p.min < toMin(w.to));
};
const NO_AGENDA_NOTE = 'La agenda no está disponible en este momento. No inventes horarios: ofrece pasar con un asesor.';
let AgentCalendarService = AgentCalendarService_1 = class AgentCalendarService {
    tools;
    calendar;
    prisma;
    googleSync;
    logger = new common_1.Logger(AgentCalendarService_1.name);
    constructor(tools, calendar, prisma, googleSync) {
        this.tools = tools;
        this.calendar = calendar;
        this.prisma = prisma;
        this.googleSync = googleSync;
    }
    async availability(claims, diaInput) {
        try {
            const check = await this.tools.bookingCheck(claims);
            const rules = this.toRules(check.reglas_agenda);
            const raw = String(diaInput ?? '').slice(0, 10);
            const todayEc = new Date(Date.now() + OFFSET_MIN * 60000)
                .toISOString()
                .slice(0, 10);
            const dia = /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw >= todayEc ? raw : todayEc;
            const startUtc = Date.parse(`${dia}T00:00:00Z`) - OFFSET_MIN * 60000;
            const busy = await this.busyIntervals(new Date(startUtc), new Date(startUtc + 8 * 86400000));
            const durMs = rules.durMin * 60000;
            const marginMs = rules.marginMin * 60000;
            const minStart = Date.now() + rules.minNoticeHours * 3600000;
            const opciones = [];
            for (let i = 0; i < 8 && opciones.length < 3; i++) {
                const ymd = new Date(Date.parse(`${dia}T00:00:00Z`) + i * 86400000)
                    .toISOString()
                    .slice(0, 10);
                const dow = new Date(`${ymd}T12:00:00Z`).getUTCDay() || 7;
                if (rules.nonWorking.has(ymd))
                    continue;
                let perDay = 0;
                for (const [from, to] of rules.hours[String(dow)] ?? []) {
                    for (let t = ecToUtc(ymd, from); t + durMs <= ecToUtc(ymd, to) && perDay < 2 && opciones.length < 3; t += 30 * 60000) {
                        if (t < minStart ||
                            blockedByClient(t, rules.prefs) ||
                            clashes(t, durMs, marginMs, busy))
                            continue;
                        opciones.push({ inicio: new Date(t).toISOString(), texto: fmt(t) });
                        perDay++;
                        t += 120 * 60000;
                    }
                }
            }
            return opciones.length
                ? {
                    opciones,
                    nota: 'Ofrece SOLO estas opciones, con su texto tal cual. Para agendar usa el campo inicio exacto.',
                }
                : {
                    opciones: [],
                    nota: 'No hay horarios libres en los próximos días con las reglas de agenda. No inventes horarios: ofrece pasar con un asesor.',
                };
        }
        catch (error) {
            this.logger.warn(`Disponibilidad no disponible: ${(0, appointment_google_sync_service_1.googleErrorText)(error)}`);
            return {
                opciones: [],
                motivo: 'agenda_no_disponible',
                nota: NO_AGENDA_NOTE,
            };
        }
    }
    async book(claims, input) {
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
        const t = (0, exports.parseVisitStart)(input.inicio);
        const durMs = rules.durMin * 60000;
        const marginMs = rules.marginMin * 60000;
        const valid = Number.isFinite(t) &&
            t >= Date.now() + rules.minNoticeHours * 3600000 &&
            (0, exports.withinVisitHours)(t, durMs, rules) &&
            !blockedByClient(t, rules.prefs);
        if (!valid) {
            return {
                ok: false,
                motivo: 'horario_no_valido',
                nota: 'Ese horario no cumple las reglas de agenda. Vuelve a usar consultar_disponibilidad y ofrece sus opciones.',
            };
        }
        const busy = await this.busyIntervals(new Date(t - marginMs), new Date(t + durMs + marginMs));
        if (clashes(t, durMs, marginMs, busy)) {
            return {
                ok: false,
                motivo: 'horario_ocupado',
                nota: 'Ese horario se acaba de ocupar. Discúlpate con naturalidad y vuelve a usar consultar_disponibilidad.',
            };
        }
        const p = await this.resolveProperty([
            input.codigo,
            check.propiedad_interes,
        ]);
        const code = p?.codigo || 'por confirmar';
        const { appointmentId } = await this.tools.registerAppointment(claims, {
            googleEventId: null,
            startsAt: new Date(t).toISOString(),
            endsAt: new Date(t + durMs).toISOString(),
            propertyCode: code === 'por confirmar' ? undefined : code,
        });
        await this.googleSync.sync(appointmentId);
        return {
            ok: true,
            cita: { cuando: fmt(t), propiedad: code },
            nota: 'Confirma la cita con calidez usando exactamente este día y hora. Luego usa pasar_a_vendedor con motivo "seguimiento de visita agendada".',
        };
    }
    async resolveProperty(codes) {
        for (const raw of new Set(codes.map((c) => String(c ?? '').trim()).filter(Boolean))) {
            const property = await this.tools.propertyDetail(raw);
            if ('codigo' in property && property.codigo)
                return property;
        }
        return null;
    }
    toRules(raw) {
        return {
            hours: raw.horario_visitas ??
                DEFAULT_HOURS,
            durMin: raw.duracion_min || 40,
            marginMin: raw.margen_min ?? 40,
            minNoticeHours: raw.anticipacion_min_horas ?? 2,
            nonWorking: new Set(raw.dias_no_laborables ?? []),
            prefs: raw.restricciones_cliente ?? {},
        };
    }
    async busyIntervals(timeMin, timeMax) {
        const appointments = await this.prisma.appointment.findMany({
            where: {
                status: {
                    in: [client_1.AppointmentStatus.AGENDADA, client_1.AppointmentStatus.CONFIRMADA],
                },
                startsAt: { lt: timeMax },
                endsAt: { gt: timeMin },
            },
            select: { startsAt: true, endsAt: true },
        });
        const busy = appointments.map((a) => ({
            s: a.startsAt.getTime(),
            e: a.endsAt.getTime(),
        }));
        try {
            const intervals = await this.calendar.freeBusy(timeMin, timeMax);
            busy.push(...intervals.map((b) => ({
                s: Date.parse(b.start),
                e: Date.parse(b.end),
            })));
        }
        catch (error) {
            this.logger.warn(`Google Calendar no respondió; disponibilidad solo con las citas de la plataforma: ${(0, appointment_google_sync_service_1.googleErrorText)(error)}`);
        }
        return busy;
    }
};
exports.AgentCalendarService = AgentCalendarService;
exports.AgentCalendarService = AgentCalendarService = AgentCalendarService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [agent_tools_service_1.AgentToolsService,
        google_calendar_service_1.GoogleCalendarService,
        prisma_service_1.PrismaService,
        appointment_google_sync_service_1.AppointmentGoogleSyncService])
], AgentCalendarService);
//# sourceMappingURL=agent-calendar.service.js.map