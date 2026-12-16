"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.greetingName = exports.renderFollowup = exports.renderReminder = exports.FOLLOWUP_BUTTONS = exports.REMINDER_BUTTONS = exports.interestLabel = exports.visitTarget = exports.REMINDER_WINDOWS = exports.REMINDER_HOURS = void 0;
exports.reminderDecision = reminderDecision;
exports.whenLabel = whenLabel;
const alert_schedule_1 = require("../property-alerts/alert-schedule");
const schedule_1 = require("../lead-capture/utils/schedule");
exports.REMINDER_HOURS = Object.fromEntries(['1', '2', '3', '4', '5', '6', '7'].map((d) => [d, [['07:00', '21:00']]]));
const H = 3600_000;
exports.REMINDER_WINDOWS = {
    '24h': { opens: 24 * H, closes: 6 * H, minNotice: 20 * H },
    '2h': { opens: 3 * H, closes: 1 * H, minNotice: 3 * H },
};
function reminderDecision(appt, kind, now, prefs) {
    const w = exports.REMINDER_WINDOWS[kind];
    const start = appt.startsAt.getTime();
    if (start - appt.createdAt.getTime() < w.minNotice)
        return { action: 'skip', reason: 'agendada_con_poca_anticipacion' };
    const opens = start - w.opens;
    const closes = start - w.closes;
    if (now.getTime() < opens)
        return { action: 'wait' };
    if (now.getTime() >= closes)
        return { action: 'skip', reason: 'fuera_de_ventana' };
    if ((0, schedule_1.isWithinSchedule)(exports.REMINDER_HOURS, now) && (0, alert_schedule_1.clientAllows)(now, prefs))
        return { action: 'send' };
    const next = (0, alert_schedule_1.nextAllowedSlot)(now, { sendHours: exports.REMINDER_HOURS, prefs });
    if (next.getTime() >= closes) {
        const general = (0, alert_schedule_1.nextAllowedSlot)(now, { sendHours: exports.REMINDER_HOURS });
        return { action: 'skip', reason: general.getTime() < closes ? 'restriccion_cliente' : 'fuera_de_ventana' };
    }
    return { action: 'wait' };
}
const TO_ARTICLE = {
    Casa: 'a la casa',
    Terreno: 'al terreno',
    Casa_y_terreno: 'a la casa con terreno',
    Departamento: 'al departamento',
    Finca: 'a la finca',
    Lote: 'al lote',
};
const THE_ARTICLE = {
    Casa: 'la casa',
    Terreno: 'el terreno',
    Casa_y_terreno: 'la casa con terreno',
    Departamento: 'el departamento',
    Finca: 'la finca',
    Lote: 'el lote',
};
const where = (p) => {
    const place = [p.referenceSector?.trim(), p.city?.name].filter(Boolean).join(', ');
    return place ? ` en ${place}` : '';
};
const visitTarget = (p) => p ? `${TO_ARTICLE[p.propertyType]}${where(p)}` : 'con nuestro asesor';
exports.visitTarget = visitTarget;
const interestLabel = (p) => p ? `${THE_ARTICLE[p.propertyType]}${where(p)}` : 'encontrar tu propiedad';
exports.interestLabel = interestLabel;
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const local = (d) => new Date(d.getTime() + schedule_1.ECUADOR_OFFSET_MINUTES * 60_000);
const ymd = (d) => local(d).toISOString().slice(0, 10);
function whenLabel(startsAt, now) {
    const l = local(startsAt);
    const hour = `${String(l.getUTCHours()).padStart(2, '0')}:${String(l.getUTCMinutes()).padStart(2, '0')}`;
    const date = `${DAYS[l.getUTCDay()]} ${l.getUTCDate()} de ${MONTHS[l.getUTCMonth()]}`;
    if (ymd(startsAt) === ymd(now))
        return `hoy a las ${hour}`;
    if (ymd(startsAt) === ymd(new Date(now.getTime() + 24 * H)))
        return `mañana ${date} a las ${hour}`;
    return `el ${date} a las ${hour}`;
}
exports.REMINDER_BUTTONS = ['Confirmo asistencia', 'Necesito reprogramar'];
exports.FOLLOWUP_BUTTONS = ['Sí, cuéntame más', 'Ya no me interesa', 'No deseo recibir avisos'];
const renderReminder = (name, target, when) => `Hola ${name}, te recordamos tu visita ${target} ${when}. Si necesitas cambiar el horario, avísanos por aquí.`;
exports.renderReminder = renderReminder;
const renderFollowup = (name, interest) => `Hola ${name}, ¿te sigue interesando ${interest}? Si quieres, te cuento las novedades o coordinamos una visita.`;
exports.renderFollowup = renderFollowup;
const greetingName = (...names) => names.map((n) => (n ?? '').trim().split(/\s+/)[0]).find(Boolean)?.slice(0, 60) || 'cliente';
exports.greetingName = greetingName;
//# sourceMappingURL=outreach-rules.js.map