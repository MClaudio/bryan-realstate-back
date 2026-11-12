import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
export declare class RecommendationFeedbackService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    clear(propertyId: string, clientId: string): Promise<{
        cleared: number;
    }>;
    getActiveForProperty(propertyId: string): Prisma.PrismaPromise<{
        client: {
            firstName: string;
            lastName: string;
            phone: string;
            id: string;
        };
        id: string;
        createdAt: Date;
        clientId: string;
        reason: import("@prisma/client").$Enums.FeedbackReason | null;
        propertyId: string;
        rating: import("@prisma/client").$Enums.FeedbackRating;
        comment: string | null;
        interestLevel: import("@prisma/client").$Enums.InterestLevel | null;
        aiReason: string | null;
    }[]>;
}
