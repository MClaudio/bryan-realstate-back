import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FilesService } from '../files/files.service';
import { RecommendationsQueueService } from '../recommendations/recommendations-queue.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import type { ConversationClaims } from './conversation-token';
import { ContactPreferences, InterestFact } from './client-profile';
import { AppointmentAdvisorNoticesService } from '../outreach/appointment-advisor-notices.service';
export interface SaveLeadDataInput {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    evidenceMessageId: string;
    interestFacts?: InterestFact[];
    contactRestriction?: {
        text: string;
        preferences?: ContactPreferences;
    };
}
export declare class AgentToolsService {
    private readonly prisma;
    private readonly files;
    private readonly recommendations;
    private readonly core;
    private readonly advisorNotices?;
    private readonly logger;
    constructor(prisma: PrismaService, files: FilesService, recommendations: RecommendationsQueueService, core: CaptureCoreService, advisorNotices?: AppointmentAdvisorNoticesService | undefined);
    private rememberInterest;
    searchProperties(input: {
        tipo?: string;
        canton?: string;
        precioMax?: number;
        precioMin?: number;
    }, claims?: ConversationClaims): Promise<{
        total: number;
        propiedades: {
            codigo: string;
            tipo: string;
            canton: string | null;
            sector: string | null;
            area_terreno_m2: number | null;
            area_construccion_m2: number | null;
            precio_usd: number;
            servicios_basicos: Prisma.JsonArray;
            topografia: import("@prisma/client").$Enums.Topography;
            zona: import("@prisma/client").$Enums.Zone;
            minutos_al_centro: number | null;
            descripcion: string | null;
        }[];
        nota: string;
    }>;
    propertyDetail(code: string, claims?: ConversationClaims): Promise<{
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
        servicios_basicos: Prisma.JsonArray;
        topografia: import("@prisma/client").$Enums.Topography;
        zona: import("@prisma/client").$Enums.Zone;
        minutos_al_centro: number | null;
        descripcion: string | null;
        encontrada: boolean;
        nota?: undefined;
    }>;
    companyInfo(topic?: string): Promise<{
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
    private evidence;
    private loadLead;
    private leadPhone;
    saveLeadData(claims: ConversationClaims, input: SaveLeadDataInput): Promise<{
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
    bookingCheck(claims: ConversationClaims): Promise<{
        listo: boolean;
        faltan: (string | null)[];
        cliente: {
            nombre: string | null;
            telefono: string | null;
            correo: string | null;
        };
        propiedad_interes: string | null;
        reglas_agenda: {
            horario_visitas: string | number | boolean | Prisma.JsonObject | Prisma.JsonArray | null;
            duracion_min: number;
            margen_min: number;
            anticipacion_min_horas: number;
            max_visitas_dia: number | null;
            dias_no_laborables: string[];
            restricciones_cliente: string | number | boolean | Prisma.JsonObject | Prisma.JsonArray | null;
        };
    }>;
    registerAppointment(claims: ConversationClaims, input: {
        googleEventId?: string | null;
        startsAt: string;
        endsAt: string;
        propertyCode?: string;
    }): Promise<{
        ok: boolean;
        appointmentId: string;
    }>;
    handoff(claims: ConversationClaims, reason: string, blocked?: {
        reason?: string | null;
        reply?: string | null;
    }): Promise<{
        ok: boolean;
        nota_interna: string;
    }>;
    setAlertsPreference(claims: ConversationClaims, input: {
        preference: 'REQUESTED' | 'OPTED_OUT';
        evidenceMessageId: string;
        criteria?: string;
    }): Promise<{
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
}
