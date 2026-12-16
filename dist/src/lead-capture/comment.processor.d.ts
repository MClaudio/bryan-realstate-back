import { OnModuleInit } from '@nestjs/common';
import { IntegrationEvent } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { InboundQueueService } from '../internal/inbound-queue.service';
import { CaptureCoreService } from './capture-core.service';
import { KeywordMatcherService } from './keyword-matcher.service';
export interface MetaCommentData {
    platform: 'FACEBOOK' | 'INSTAGRAM' | 'TIKTOK';
    commentId: string;
    postId: string | null;
    parentId?: string | null;
    text: string;
    authorId: string | null;
    authorName?: string | null;
    createdTime?: number | string | null;
    verb?: string | null;
    accountId?: string | null;
}
export interface Bre13Result {
    reply?: {
        ok: boolean;
        id?: string | null;
        error?: string | null;
    };
}
export interface Bre11Result {
    dm?: {
        ok: boolean;
        id?: string | null;
        error?: string | null;
    };
    publicReply?: {
        ok: boolean;
        id?: string | null;
        error?: string | null;
    };
}
export declare class CommentProcessor implements OnModuleInit {
    private readonly prisma;
    private readonly queue;
    private readonly core;
    private readonly matcher;
    private readonly n8n;
    private readonly logger;
    constructor(prisma: PrismaService, queue: InboundQueueService, core: CaptureCoreService, matcher: KeywordMatcherService, n8n: N8nClientService);
    onModuleInit(): void;
    private isOwnAccount;
    handle(event: IntegrationEvent): Promise<void | 'IGNORED'>;
    private reply;
    private replyTiktok;
    private setStatus;
    private toDate;
}
