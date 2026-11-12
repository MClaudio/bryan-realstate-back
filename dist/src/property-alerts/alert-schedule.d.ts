import { ContactPreferences } from '../agent/client-profile';
import { WeeklySchedule } from '../lead-capture/utils/schedule';
export declare const DEFAULT_SEND_HOURS: WeeklySchedule;
export declare const clientAllows: (date: Date, prefs: ContactPreferences | null | undefined) => boolean;
export declare function nextAllowedSlot(from: Date, opts: {
    sendHours?: WeeklySchedule | null;
    nonWorkingDays?: string[];
    prefs?: ContactPreferences | null;
}): Date;
