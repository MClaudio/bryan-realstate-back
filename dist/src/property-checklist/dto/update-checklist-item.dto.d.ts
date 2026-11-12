import { ProcessType } from '@prisma/client';
export declare class UpdateChecklistItemDto {
    side: ProcessType;
    itemKey: string;
    checked: boolean;
}
