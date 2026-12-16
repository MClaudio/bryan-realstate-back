export type WeeklySchedule = Record<string, [string, string][]>;
export declare const ECUADOR_OFFSET_MINUTES: number;
export declare const ecuadorWallClock: (date: Date) => {
    isoDay: number;
    minutes: number;
    ymd: string;
};
export declare const isWithinSchedule: (schedule: WeeklySchedule | null | undefined, date: Date) => boolean;
