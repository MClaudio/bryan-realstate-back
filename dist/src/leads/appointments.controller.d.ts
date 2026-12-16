import { AppointmentStatus } from '@prisma/client';
import { AppointmentsService } from './appointments.service';
declare class ListAppointmentsQuery {
    from?: string;
    to?: string;
    status?: AppointmentStatus;
    assignedUserId?: string;
}
declare class CreateAppointmentDto {
    startsAt: string;
    durationMin?: number;
    clientId?: string | null;
    leadId?: string | null;
    propertyId?: string | null;
    assignedUserId?: string | null;
    notes?: string | null;
    force?: boolean;
}
declare class UpdateAppointmentDto {
    status?: AppointmentStatus;
    notes?: string | null;
    assignedUserId?: string | null;
    startsAt?: string;
    durationMin?: number;
    force?: boolean;
}
type AuthedRequest = {
    user: {
        userId: string;
    };
};
export declare class AppointmentsController {
    private readonly appointments;
    constructor(appointments: AppointmentsService);
    list(q: ListAppointmentsQuery): import("@prisma/client").Prisma.PrismaPromise<({
        client: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string;
        } | null;
        property: {
            id: string;
            city: {
                name: string;
            } | null;
            code: string;
            address: string;
            locationUrl: string;
            propertyType: import("@prisma/client").$Enums.PropertyType;
        } | null;
        lead: {
            id: string;
            client: {
                phone: string;
            } | null;
            refCode: string;
            stage: import("@prisma/client").$Enums.LeadStage;
            firstName: string | null;
            lastName: string | null;
            phone: string | null;
            identity: {
                externalId: string;
                displayName: string | null;
                kind: import("@prisma/client").$Enums.IdentityKind;
            };
            assignedUser: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
        } | null;
        assignedUser: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string | null;
        } | null;
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        clientId: string | null;
        propertyId: string | null;
        assignedUserId: string | null;
        status: import("@prisma/client").$Enums.AppointmentStatus;
        notes: string | null;
        leadId: string | null;
        startsAt: Date;
        endsAt: Date;
        googleEventId: string | null;
        googleSyncPending: boolean;
        googleSyncError: string | null;
        reminder24hSent: boolean;
        reminder2hSent: boolean;
        reminder24hAt: Date | null;
        reminder2hAt: Date | null;
        reminderError: string | null;
        confirmedAt: Date | null;
        rescheduleRequestedAt: Date | null;
        createdBy: string;
        createdByUserId: string | null;
        assignedNoticeAt: Date | null;
        advisorReminderAt: Date | null;
        advisorNoticeError: string | null;
    })[]>;
    search(q?: string): Promise<{
        leads: {
            id: string;
            refCode: string;
            clientId: string | null;
            stage: import("@prisma/client").$Enums.LeadStage;
            propertyId: string | null;
            assignedUserId: string | null;
            firstName: string | null;
            lastName: string | null;
        }[];
        clients: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string;
        }[];
        properties: {
            id: string;
            city: {
                name: string;
            } | null;
            code: string;
            address: string;
            propertyType: import("@prisma/client").$Enums.PropertyType;
        }[];
    }>;
    findOne(id: string): Promise<{
        client: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string;
        } | null;
        property: {
            id: string;
            city: {
                name: string;
            } | null;
            code: string;
            address: string;
            locationUrl: string;
            propertyType: import("@prisma/client").$Enums.PropertyType;
        } | null;
        lead: {
            id: string;
            client: {
                phone: string;
            } | null;
            refCode: string;
            stage: import("@prisma/client").$Enums.LeadStage;
            firstName: string | null;
            lastName: string | null;
            phone: string | null;
            identity: {
                externalId: string;
                displayName: string | null;
                kind: import("@prisma/client").$Enums.IdentityKind;
            };
            assignedUser: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
        } | null;
        assignedUser: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string | null;
        } | null;
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        clientId: string | null;
        propertyId: string | null;
        assignedUserId: string | null;
        status: import("@prisma/client").$Enums.AppointmentStatus;
        notes: string | null;
        leadId: string | null;
        startsAt: Date;
        endsAt: Date;
        googleEventId: string | null;
        googleSyncPending: boolean;
        googleSyncError: string | null;
        reminder24hSent: boolean;
        reminder2hSent: boolean;
        reminder24hAt: Date | null;
        reminder2hAt: Date | null;
        reminderError: string | null;
        confirmedAt: Date | null;
        rescheduleRequestedAt: Date | null;
        createdBy: string;
        createdByUserId: string | null;
        assignedNoticeAt: Date | null;
        advisorReminderAt: Date | null;
        advisorNoticeError: string | null;
    }>;
    create(req: AuthedRequest, dto: CreateAppointmentDto): Promise<{
        warning: string | null;
        client: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string;
        } | null;
        property: {
            id: string;
            city: {
                name: string;
            } | null;
            code: string;
            address: string;
            locationUrl: string;
            propertyType: import("@prisma/client").$Enums.PropertyType;
        } | null;
        lead: {
            id: string;
            client: {
                phone: string;
            } | null;
            refCode: string;
            stage: import("@prisma/client").$Enums.LeadStage;
            firstName: string | null;
            lastName: string | null;
            phone: string | null;
            identity: {
                externalId: string;
                displayName: string | null;
                kind: import("@prisma/client").$Enums.IdentityKind;
            };
            assignedUser: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
        } | null;
        assignedUser: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string | null;
        } | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        clientId: string | null;
        propertyId: string | null;
        assignedUserId: string | null;
        status: import("@prisma/client").$Enums.AppointmentStatus;
        notes: string | null;
        leadId: string | null;
        startsAt: Date;
        endsAt: Date;
        googleEventId: string | null;
        googleSyncPending: boolean;
        googleSyncError: string | null;
        reminder24hSent: boolean;
        reminder2hSent: boolean;
        reminder24hAt: Date | null;
        reminder2hAt: Date | null;
        reminderError: string | null;
        confirmedAt: Date | null;
        rescheduleRequestedAt: Date | null;
        createdBy: string;
        createdByUserId: string | null;
        assignedNoticeAt: Date | null;
        advisorReminderAt: Date | null;
        advisorNoticeError: string | null;
    }>;
    update(req: AuthedRequest, id: string, dto: UpdateAppointmentDto): Promise<{
        calendarWarning: string | null;
        warning: string | null;
        client: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string;
        } | null;
        property: {
            id: string;
            city: {
                name: string;
            } | null;
            code: string;
            address: string;
            locationUrl: string;
            propertyType: import("@prisma/client").$Enums.PropertyType;
        } | null;
        lead: {
            id: string;
            client: {
                phone: string;
            } | null;
            refCode: string;
            stage: import("@prisma/client").$Enums.LeadStage;
            firstName: string | null;
            lastName: string | null;
            phone: string | null;
            identity: {
                externalId: string;
                displayName: string | null;
                kind: import("@prisma/client").$Enums.IdentityKind;
            };
            assignedUser: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
        } | null;
        assignedUser: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string | null;
        } | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        clientId: string | null;
        propertyId: string | null;
        assignedUserId: string | null;
        status: import("@prisma/client").$Enums.AppointmentStatus;
        notes: string | null;
        leadId: string | null;
        startsAt: Date;
        endsAt: Date;
        googleEventId: string | null;
        googleSyncPending: boolean;
        googleSyncError: string | null;
        reminder24hSent: boolean;
        reminder2hSent: boolean;
        reminder24hAt: Date | null;
        reminder2hAt: Date | null;
        reminderError: string | null;
        confirmedAt: Date | null;
        rescheduleRequestedAt: Date | null;
        createdBy: string;
        createdByUserId: string | null;
        assignedNoticeAt: Date | null;
        advisorReminderAt: Date | null;
        advisorNoticeError: string | null;
    }>;
    remove(req: AuthedRequest, id: string): Promise<{
        ok: boolean;
        calendarWarning: string | null;
    }>;
}
export {};
