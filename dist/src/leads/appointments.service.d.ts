import { AppointmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
export declare class AppointmentsService {
    private readonly prisma;
    private readonly n8n;
    private readonly core;
    constructor(prisma: PrismaService, n8n: N8nClientService, core: CaptureCoreService);
    list(q: {
        from?: string;
        to?: string;
        status?: AppointmentStatus;
    }): Prisma.PrismaPromise<({
        client: {
            firstName: string;
            lastName: string;
            phone: string;
            id: string;
        } | null;
        property: {
            city: {
                name: string;
            } | null;
            address: string;
            id: string;
            code: string;
        } | null;
        lead: {
            firstName: string | null;
            lastName: string | null;
            id: string;
            refCode: string;
            identity: {
                displayName: string | null;
                kind: import("@prisma/client").$Enums.IdentityKind;
                externalId: string;
            };
            assignedUser: {
                firstName: string;
                lastName: string;
                id: string;
            } | null;
        } | null;
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        clientId: string | null;
        status: import("@prisma/client").$Enums.AppointmentStatus;
        propertyId: string | null;
        leadId: string | null;
        startsAt: Date;
        endsAt: Date;
        googleEventId: string | null;
        reminder24hSent: boolean;
        reminder2hSent: boolean;
        reminder24hAt: Date | null;
        reminder2hAt: Date | null;
        reminderError: string | null;
        confirmedAt: Date | null;
        rescheduleRequestedAt: Date | null;
        createdBy: string;
        createdByUserId: string | null;
    })[]>;
    update(id: string, dto: {
        status?: AppointmentStatus;
        notes?: string | null;
    }, userId: string): Promise<{
        calendarWarning: string | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        clientId: string | null;
        status: import("@prisma/client").$Enums.AppointmentStatus;
        propertyId: string | null;
        leadId: string | null;
        startsAt: Date;
        endsAt: Date;
        googleEventId: string | null;
        reminder24hSent: boolean;
        reminder2hSent: boolean;
        reminder24hAt: Date | null;
        reminder2hAt: Date | null;
        reminderError: string | null;
        confirmedAt: Date | null;
        rescheduleRequestedAt: Date | null;
        createdBy: string;
        createdByUserId: string | null;
    }>;
}
