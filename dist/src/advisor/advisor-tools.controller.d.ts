import { ClientsService } from '../clients/clients.service';
import { PrismaService } from '../prisma/prisma.service';
import { CalendarToolAdvisorDto, ListCalendarAdvisorDto, RegisterClientAdvisorDto } from './advisor-tools.dto';
import { AdvisorCalendarService } from './advisor-calendar.service';
import { AdvisorCalendarToolService } from './advisor-calendar-tool.service';
export declare class AdvisorToolsController {
    private readonly clients;
    private readonly prisma;
    private readonly calendar;
    private readonly calendarTool;
    constructor(clients: ClientsService, prisma: PrismaService, calendar: AdvisorCalendarService, calendarTool: AdvisorCalendarToolService);
    manageCalendar(dto: CalendarToolAdvisorDto): Promise<{
        resultado: string;
    }>;
    listCalendar(dto: ListCalendarAdvisorDto): Promise<{
        resultado: string;
        motivo: string;
    } | {
        resultado: string;
        motivo?: undefined;
    }>;
    registerClient(dto: RegisterClientAdvisorDto): Promise<{
        ok: boolean;
        cliente: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string;
            googleContactId: string | null;
        } | null;
        google: string;
        motivo?: undefined;
        clientId?: undefined;
        mensaje?: undefined;
    } | {
        ok: boolean;
        motivo: string;
        clientId: string | null;
        mensaje: string;
        cliente?: undefined;
        google?: undefined;
    } | {
        ok: boolean;
        motivo: string;
        mensaje: string;
        cliente?: undefined;
        google?: undefined;
        clientId?: undefined;
    }>;
}
