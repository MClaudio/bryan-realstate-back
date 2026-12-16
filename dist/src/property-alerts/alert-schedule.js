"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clientAllows = exports.DEFAULT_SEND_HOURS = void 0;
exports.nextAllowedSlot = nextAllowedSlot;
const schedule_1 = require("../lead-capture/utils/schedule");
exports.DEFAULT_SEND_HOURS = {
    '1': [['09:00', '19:00']],
    '2': [['09:00', '19:00']],
    '3': [['09:00', '19:00']],
    '4': [['09:00', '19:00']],
    '5': [['09:00', '19:00']],
    '6': [['09:00', '14:00']],
};
const STEP_MS = 15 * 60_000;
const MAX_LOOKAHEAD_MS = 21 * 86400_000;
const toMin = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + (m || 0);
};
const clientAllows = (date, prefs) => {
    if (!prefs)
        return true;
    const { isoDay, minutes, ymd } = (0, schedule_1.ecuadorWallClock)(date);
    if (prefs.no_contact_until && ymd < prefs.no_contact_until)
        return false;
    if (prefs.allowed_days?.length && !prefs.allowed_days.includes(isoDay))
        return false;
    return !(prefs.no_contact_windows ?? []).some((w) => w.days.includes(isoDay) && minutes >= toMin(w.from) && minutes < toMin(w.to));
};
exports.clientAllows = clientAllows;
function nextAllowedSlot(from, opts) {
    const hours = opts.sendHours && Object.keys(opts.sendHours).length ? opts.sendHours : exports.DEFAULT_SEND_HOURS;
    const holidays = new Set(opts.nonWorkingDays ?? []);
    const ok = (d) => (0, schedule_1.isWithinSchedule)(hours, d) && !holidays.has((0, schedule_1.ecuadorWallClock)(d).ymd) && (0, exports.clientAllows)(d, opts.prefs);
    if (ok(from))
        return from;
    let t = Math.ceil(from.getTime() / STEP_MS) * STEP_MS;
    const limit = from.getTime() + MAX_LOOKAHEAD_MS;
    while (t <= limit) {
        const d = new Date(t);
        if (ok(d))
            return d;
        t += STEP_MS;
    }
    return new Date(limit);
}
//# sourceMappingURL=alert-schedule.js.map