import type { ConfigType } from '@nestjs/config';
import aiConfig from './ai.config';
export interface RawContactInput {
    givenName?: string | null;
    familyName?: string | null;
    displayName?: string | null;
    phones?: string[];
    emails?: string[];
    birthday?: string | null;
    address?: string | null;
    organization?: string | null;
    biography?: string | null;
    notes?: string | null;
    interestDescription?: string | null;
}
export interface ParsedContact {
    firstName: string;
    lastName: string;
    phone: string | null;
    email: string | null;
    birthDate: string | null;
    address: string | null;
    notes: string | null;
    interestDescription: string | null;
}
interface RawAiOutput {
    firstName?: unknown;
    lastName?: unknown;
    phone?: unknown;
    phoneCountry?: unknown;
    email?: unknown;
    birthDate?: unknown;
    address?: unknown;
    notes?: unknown;
    interestDescription?: unknown;
}
export declare class ContactAiParserService {
    private readonly config;
    private readonly logger;
    private client;
    constructor(config: ConfigType<typeof aiConfig>);
    private pausedUntil;
    private static readonly QUOTA_PAUSE_MS;
    private static readonly NO_CREDIT_MESSAGE;
    isEnabled(): boolean;
    getUnavailableReason(): string | null;
    parseContact(input: RawContactInput): Promise<ParsedContact | null>;
    parseContactDetailed(input: RawContactInput): Promise<{
        contact: ParsedContact | null;
        error: string | null;
    }>;
    private isNoCreditError;
    parseMany(inputs: RawContactInput[]): Promise<Array<ParsedContact | null>>;
    private getClient;
    private requestCompletion;
    private compactInput;
    sanitize(output: RawAiOutput, input: RawContactInput): ParsedContact;
    private recoverDroppedNameWords;
    private resolvePhone;
    private resolveBirthDate;
}
export {};
