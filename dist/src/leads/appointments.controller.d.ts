import { AppointmentStatus } from '@prisma/client';
import { AppointmentsService } from './appointments.service';
declare class ListAppointmentsQuery {
    from?: string;
    to?: string;
    status?: AppointmentStatus;
}
declare class UpdateAppointmentDto {
    status?: AppointmentStatus;
    notes?: string | null;
}
export declare class AppointmentsController {
    private readonly appointments;
    constructor(appointments: AppointmentsService);
    list(q: ListAppointmentsQuery): import("@prisma/client").Prisma.PrismaPromise<({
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
    update(req: {
        user: {
            userId: string;
        };
    }, id: string, dto: UpdateAppointmentDto): Promise<{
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
export {};
