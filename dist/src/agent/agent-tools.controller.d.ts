import { Req } from '@nestjs/common';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { AgentToolsService } from './agent-tools.service';
import { AgentCalendarService } from './agent-calendar.service';
import type { ConversationClaims } from './conversation-token';
import { ReplyAuditService } from './reply-audit.service';
import { AlertsPreferenceDto, CompanyInfoDto, AvailabilityDto, BookAppointmentDto, HandoffDto, PropertyDetailDto, RegisterAppointmentDto, ReplySentDto, SaveLeadDataDto, SearchPropertiesDto, ValidateReplyDto, AgentBaseDto } from './dto/agent-tools.dto';
type Req = {
    conversation: ConversationClaims;
};
export declare class AgentToolsController {
    private readonly tools;
    private readonly calendar;
    private readonly prisma;
    private readonly core;
    private readonly redis;
    private readonly replyAudit;
    constructor(tools: AgentToolsService, calendar: AgentCalendarService, prisma: PrismaService, core: CaptureCoreService, redis: Redis, replyAudit: ReplyAuditService);
    search(req: Req, dto: SearchPropertiesDto): Promise<{
        total: number;
        propiedades: {
            codigo: string;
            tipo: string;
            canton: string | null;
            sector: string | null;
            area_terreno_m2: number | null;
            area_construccion_m2: number | null;
            precio_usd: number;
            servicios_basicos: import("@prisma/client/runtime/client").JsonArray;
            topografia: import("@prisma/client").$Enums.Topography;
            zona: import("@prisma/client").$Enums.Zone;
            minutos_al_centro: number | null;
            descripcion: string | null;
        }[];
        nota: string;
    }>;
    detail(req: Req, dto: PropertyDetailDto): Promise<{
        encontrada: boolean;
        nota: string;
    } | {
        descripcion_larga: string | null;
        ubicacion_maps: string | null;
        fotos: string[];
        codigo: string;
        tipo: string;
        canton: string | null;
        sector: string | null;
        area_terreno_m2: number | null;
        area_construccion_m2: number | null;
        precio_usd: number;
        servicios_basicos: import("@prisma/client/runtime/client").JsonArray;
        topografia: import("@prisma/client").$Enums.Topography;
        zona: import("@prisma/client").$Enums.Zone;
        minutos_al_centro: number | null;
        descripcion: string | null;
        encontrada: boolean;
        nota?: undefined;
    }>;
    company(dto: CompanyInfoDto): Promise<{
        empresa: {
            email: string | null;
            phone: string;
            companyName: string;
            facebookProfile: string | null;
            instagramProfile: string | null;
            youtubeProfile: string | null;
            whatsappLink: string | null;
        } | null;
        preguntas_frecuentes: {
            topic: string;
            question: string;
            answer: string;
        }[];
        nota: string;
    }>;
    leadData(req: Req, dto: SaveLeadDataDto): Promise<{
        ok: boolean;
        error: string;
        nota: string;
        guardado?: undefined;
        faltan?: undefined;
    } | {
        ok: boolean;
        guardado: {
            nombre: string | null;
            apellido: string | null;
            correo: string | null;
            telefono_whatsapp: string | null;
            perfil: string;
        };
        faltan: (string | null)[];
        error?: undefined;
        nota?: undefined;
    }>;
    bookingCheck(req: Req, _dto: AgentBaseDto): Promise<{
        listo: boolean;
        faltan: (string | null)[];
        cliente: {
            nombre: string | null;
            telefono: string | null;
            correo: string | null;
        };
        propiedad_interes: string | null;
        reglas_agenda: {
            horario_visitas: string | number | boolean | import("@prisma/client/runtime/client").JsonObject | import("@prisma/client/runtime/client").JsonArray | null;
            duracion_min: number;
            margen_min: number;
            anticipacion_min_horas: number;
            max_visitas_dia: number | null;
            dias_no_laborables: string[];
            restricciones_cliente: string | number | boolean | import("@prisma/client/runtime/client").JsonObject | import("@prisma/client/runtime/client").JsonArray | null;
        };
    }>;
    appointment(req: Req, dto: RegisterAppointmentDto): Promise<{
        ok: boolean;
        appointmentId: string;
    }>;
    availability(req: Req, dto: AvailabilityDto): Promise<{
        opciones: {
            inicio: string;
            texto: string;
        }[];
        nota: string;
        motivo?: undefined;
    } | {
        opciones: never[];
        motivo: string;
        nota: string;
    }>;
    bookAppointment(req: Req, dto: BookAppointmentDto): Promise<{
        ok: boolean;
        motivo: string;
        faltan: string;
        nota: string;
        cita?: undefined;
    } | {
        ok: boolean;
        motivo: string;
        nota: string;
        faltan?: undefined;
        cita?: undefined;
    } | {
        ok: boolean;
        cita: {
            cuando: string;
            propiedad: string;
        };
        nota: string;
        motivo?: undefined;
        faltan?: undefined;
    }>;
    handoff(req: Req, dto: HandoffDto): Promise<{
        ok: boolean;
        nota_interna: string;
    }>;
    subscribe(req: Req, dto: AlertsPreferenceDto): Promise<{
        ok: boolean;
        faltan: (string | null)[];
        nota: string;
        preferencia?: undefined;
    } | {
        ok: boolean;
        preferencia: "REQUESTED" | "OPTED_OUT";
        faltan?: undefined;
        nota?: undefined;
    }>;
    unsubscribe(req: Req, dto: AlertsPreferenceDto): Promise<{
        ok: boolean;
        faltan: (string | null)[];
        nota: string;
        preferencia?: undefined;
    } | {
        ok: boolean;
        preferencia: "REQUESTED" | "OPTED_OUT";
        faltan?: undefined;
        nota?: undefined;
    }>;
    validate(req: Req, dto: ValidateReplyDto): Promise<{
        status: "OK" | "CORRECTED" | "BLOCKED";
        messages: string[];
        violations: string[];
        blockedStreak: number;
        escalate: boolean;
    }>;
    sent(req: Req, dto: ReplySentDto): Promise<{
        ok: boolean;
    }>;
}
export {};
