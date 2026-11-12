import { PrismaService } from '../prisma/prisma.service';
import { HeartbeatDto, InboundCommentDto, InboundEventDto } from './dto/inbound-event.dto';
import { InboundQueueService } from './inbound-queue.service';
import { IntegrationEventsService } from './integration-events.service';
export declare class InternalController {
    private readonly events;
    private readonly queue;
    private readonly prisma;
    constructor(events: IntegrationEventsService, queue: InboundQueueService, prisma: PrismaService);
    inboundComment(dto: InboundCommentDto): Promise<{
        accepted: boolean;
        duplicate: boolean;
        id: string;
    }>;
    inboundChatwoot(dto: InboundEventDto): Promise<{
        accepted: boolean;
        duplicate: boolean;
        id: string;
    }>;
    heartbeat(dto: HeartbeatDto): Promise<{
        ok: boolean;
    }>;
    private accept;
}
