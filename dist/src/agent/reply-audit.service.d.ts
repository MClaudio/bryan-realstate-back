import { PrismaService } from '../prisma/prisma.service';
import { AuditIssue, ReplyAuditorAiService } from '../ai/reply-auditor-ai.service';
import type { ConversationClaims } from './conversation-token';
export interface ReplyAuditOutcome {
    status: 'OK' | 'CORRECTED' | 'BLOCKED';
    messages: string[];
    violations: string[];
    originalReply: string;
    finalReply: string | null;
    auditor: {
        verdict: string;
        issues: AuditIssue[];
        model: string;
        latencyMs: number;
        hints: string[];
    } | null;
    usedFallbackRules: boolean;
    handoffReply: string | null;
    escalationReason: string | null;
    sensitive: boolean;
}
export declare const trimForAudit: (value: unknown, depth?: number) => unknown;
export declare class ReplyAuditService {
    private readonly prisma;
    private readonly auditor;
    constructor(prisma: PrismaService, auditor: ReplyAuditorAiService);
    audit(claims: ConversationClaims, input: {
        reply: string;
        intent?: string;
        facts?: unknown[];
    }): Promise<ReplyAuditOutcome>;
    private decide;
    private escalation;
}
export declare const safeHandoffReply: (text: string | null | undefined, hosts: string[]) => string | null;
export declare const describeBlock: (violations: string[], issues: AuditIssue[]) => string;
