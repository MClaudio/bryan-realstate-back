import { PrismaService } from '../prisma/prisma.service';
export declare class LeadReportsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    summary(fromIso?: string, toIso?: string): Promise<{
        range: {
            from: Date;
            to: Date;
        };
        totals: {
            leads: number;
            unattendedNow: number;
            appointments: number;
            won: number;
            reachedVisit: number;
        };
        byChannel: {
            source: import("@prisma/client").$Enums.LeadChannel;
            total: number;
        }[];
        byStage: {
            stage: "NUEVO" | "CONTACTADO" | "INTERESADO" | "CITA_AGENDADA" | "VISITA_REALIZADA" | "NEGOCIACION" | "GANADO" | "PERDIDO";
            total: number;
        }[];
        byDay: {
            day: string;
            total: number;
        }[];
        commentFunnel: {
            platform: import("@prisma/client").$Enums.SocialPlatform;
            comments: number;
            matched: number;
            replied: number;
            failed: number;
        }[];
        appointmentsByStatus: {
            status: import("@prisma/client").$Enums.AppointmentStatus;
            total: number;
        }[];
        topPosts: {
            socialPostId: string | null;
            leads: number;
            platform: import("@prisma/client").$Enums.SocialPlatform | null;
            permalink: string | null;
            keywords: string[];
            propertyCode: string | null;
        }[];
        topKeywords: {
            keyword: string | null;
            total: number;
        }[];
        firstResponse: {
            source: string;
            avg_min: number | null;
            median_min: number | null;
            n: number;
        }[];
        byAdvisor: {
            userId: string | null;
            name: string;
            leads: number;
            visits: number;
            won: number;
            lost: number;
        }[];
    }>;
}
