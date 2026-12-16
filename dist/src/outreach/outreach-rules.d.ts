import { PropertyType } from '@prisma/client';
import type { ContactPreferences } from '../agent/client-profile';
import { WeeklySchedule } from '../lead-capture/utils/schedule';
export declare const REMINDER_HOURS: WeeklySchedule;
export type ReminderKind = '24h' | '2h';
export declare const REMINDER_WINDOWS: Record<ReminderKind, {
    opens: number;
    closes: number;
    minNotice: number;
}>;
export type ReminderSkipReason = 'agendada_con_poca_anticipacion' | 'fuera_de_ventana' | 'restriccion_cliente';
export type ReminderDecision = {
    action: 'send';
} | {
    action: 'wait';
} | {
    action: 'skip';
    reason: ReminderSkipReason;
};
export declare function reminderDecision(appt: {
    startsAt: Date;
    createdAt: Date;
}, kind: ReminderKind, now: Date, prefs?: ContactPreferences | null): ReminderDecision;
type PropertyLabelInput = {
    propertyType: PropertyType;
    referenceSector?: string | null;
    city?: {
        name: string;
    } | null;
} | null | undefined;
export declare const visitTarget: (p: PropertyLabelInput) => string;
export declare const interestLabel: (p: PropertyLabelInput) => string;
export declare function whenLabel(startsAt: Date, now: Date): string;
export declare const REMINDER_BUTTONS: readonly ["Confirmo asistencia", "Necesito reprogramar"];
export declare const FOLLOWUP_BUTTONS: readonly ["Sí, cuéntame más", "Ya no me interesa", "No deseo recibir avisos"];
export declare const renderReminder: (name: string, target: string, when: string) => string;
export declare const renderFollowup: (name: string, interest: string) => string;
export declare const greetingName: (...names: (string | null | undefined)[]) => string;
export {};
