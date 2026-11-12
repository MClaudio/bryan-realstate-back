"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isWithinSchedule = exports.ecuadorWallClock = exports.ECUADOR_OFFSET_MINUTES = void 0;
exports.ECUADOR_OFFSET_MINUTES = -5 * 60;
const ecuadorWallClock = (date) => {
    const local = new Date(date.getTime() + exports.ECUADOR_OFFSET_MINUTES * 60_000);
    const dow = local.getUTCDay();
    return {
        isoDay: dow === 0 ? 7 : dow,
        minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
        ymd: local.toISOString().slice(0, 10),
    };
};
exports.ecuadorWallClock = ecuadorWallClock;
const toMinutes = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};
const isWithinSchedule = (schedule, date) => {
    if (!schedule)
        return false;
    const { isoDay, minutes } = (0, exports.ecuadorWallClock)(date);
    const ranges = schedule[String(isoDay)] ?? [];
    return ranges.some(([from, to]) => minutes >= toMinutes(from) && minutes < toMinutes(to));
};
exports.isWithinSchedule = isWithinSchedule;
//# sourceMappingURL=schedule.js.map