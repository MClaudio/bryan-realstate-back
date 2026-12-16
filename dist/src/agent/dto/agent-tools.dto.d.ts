import { PROFILE_FIELDS } from '../client-profile';
export declare class AgentBaseDto {
    conversationToken: string;
}
export declare class SearchPropertiesDto extends AgentBaseDto {
    tipo?: string;
    canton?: string;
    precioMax?: number;
    precioMin?: number;
}
export declare class PropertyDetailDto extends AgentBaseDto {
    codigo: string;
}
export declare class CompanyInfoDto extends AgentBaseDto {
    tema?: string;
}
export declare class InterestFactDto {
    field: (typeof PROFILE_FIELDS)[number];
    value: string | number | string[];
}
export declare class ContactRestrictionDto {
    text: string;
    preferences?: Record<string, unknown>;
}
export declare class SaveLeadDataDto extends AgentBaseDto {
    evidenceMessageId: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    interestFacts?: InterestFactDto[];
    contactRestriction?: ContactRestrictionDto;
}
export declare class RegisterAppointmentDto extends AgentBaseDto {
    googleEventId: string;
    startsAt: string;
    endsAt: string;
    propertyCode?: string;
}
export declare class HandoffDto extends AgentBaseDto {
    motivo: string;
}
export declare class AvailabilityDto extends AgentBaseDto {
    dia?: string;
}
export declare class BookAppointmentDto extends AgentBaseDto {
    inicio: string;
    codigo?: string;
}
export declare class AlertsPreferenceDto extends AgentBaseDto {
    evidenceMessageId: string;
    criterio?: string;
}
export declare class ValidateReplyDto extends AgentBaseDto {
    reply: string;
    intent?: string;
    facts?: unknown[];
    model?: string;
    latencyMs?: number;
    toolsUsed?: unknown[];
}
export declare class ReplySentDto extends AgentBaseDto {
    chatwootMessageIds?: number[];
    texts: string[];
}
