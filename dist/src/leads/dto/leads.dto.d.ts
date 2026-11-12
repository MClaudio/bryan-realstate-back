import { LeadChannel, LeadStage } from '@prisma/client';
export declare class ListLeadsQuery {
    stage?: LeadStage;
    source?: LeadChannel;
    assignedUserId?: string;
    propertyId?: string;
    q?: string;
    from?: string;
    to?: string;
    unattended?: string;
    page?: number;
    pageSize?: number;
}
export declare class UpdateLeadDto {
    stage?: LeadStage;
    assignedUserId?: string | null;
    propertyId?: string | null;
    lostReason?: string | null;
    botPaused?: boolean;
    firstName?: string;
    lastName?: string;
    email?: string | null;
}
export declare class ConvertLeadDto {
    firstName: string;
    lastName: string;
    phone: string;
    email?: string | null;
}
