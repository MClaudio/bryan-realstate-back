import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
export interface GoogleContactPayload {
    googleContactId?: string | null;
    fullName?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    phone?: string | null;
    biography?: string | null;
    phones?: string[];
    emails?: string[];
    birthday?: string | null;
    address?: string | null;
    organization?: string | null;
}
export declare class GoogleContactsService {
    private readonly prisma;
    private readonly configService;
    private readonly logger;
    constructor(prisma: PrismaService, configService: ConfigService);
    getAuthorizationUrl(): string;
    exchangeCodeForTokens(code: string): Promise<{
        hasRefreshToken: boolean;
        expiresAt: string | null;
    }>;
    getTokenStatus(): Promise<{
        connected: boolean;
        needsReauth: boolean;
        hasRefreshToken: boolean;
        expiresAt: string | null;
        lastRefreshAt: string | null;
        lastError: string | null;
    }>;
    listAllContacts(): Promise<GoogleContactPayload[]>;
    findDuplicateContactByEmailOrPhone(email?: string | null, phone?: string | null): Promise<GoogleContactPayload | null>;
    createContact(contact: GoogleContactPayload): Promise<GoogleContactPayload>;
    updateContact(googleContactId: string, contact: GoogleContactPayload): Promise<GoogleContactPayload>;
    private getPeopleClient;
    private createOAuthClient;
    ensureFreshToken(): Promise<{
        expiresAt: string | null;
    }>;
    private getAuthorizedClient;
    private persistTokens;
    private mapPerson;
    private fromGoogleDate;
    private toGoogleDate;
    private withRetry;
    private handleInvalidGrantError;
}
