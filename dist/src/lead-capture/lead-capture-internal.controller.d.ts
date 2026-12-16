import { SocialPlatform } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InboundQueueService } from '../internal/inbound-queue.service';
import { IntegrationEventsService } from '../internal/integration-events.service';
import { InboundEvolutionDto, OutboundEvolutionMessageDto } from './dto/evolution.dto';
import { EvolutionProcessor } from './evolution.processor';
declare class ActivePostsDto {
    platform: SocialPlatform;
}
export declare class LeadCaptureInternalController {
    private readonly events;
    private readonly queue;
    private readonly evolution;
    private readonly prisma;
    constructor(events: IntegrationEventsService, queue: InboundQueueService, evolution: EvolutionProcessor, prisma: PrismaService);
    inboundEvolution(dto: InboundEvolutionDto): Promise<{
        route: "polo" | "ignored";
        reason: string | undefined;
        duplicate?: undefined;
    } | {
        route: string;
        duplicate: boolean;
        reason?: undefined;
    }>;
    activePosts(dto: ActivePostsDto): Promise<{
        posts: {
            externalPostId: string | null;
            permalink: string | null;
        }[];
    }>;
    outbound(dto: OutboundEvolutionMessageDto): Promise<{
        registered: boolean;
    }>;
}
export {};
