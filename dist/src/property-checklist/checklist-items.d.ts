import { ProcessType } from '@prisma/client';
export interface ChecklistItemDefinition {
    key: string;
    label: string;
}
export declare const CHECKLIST_ITEMS: Record<ProcessType, ChecklistItemDefinition[]>;
export declare function isValidItem(side: ProcessType, key: string): boolean;
