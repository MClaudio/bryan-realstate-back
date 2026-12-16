"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeadReportsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const OPEN = [client_1.LeadStage.NUEVO, client_1.LeadStage.CONTACTADO, client_1.LeadStage.INTERESADO, client_1.LeadStage.CITA_AGENDADA, client_1.LeadStage.VISITA_REALIZADA, client_1.LeadStage.NEGOCIACION];
const REACHED_VISIT = [client_1.LeadStage.CITA_AGENDADA, client_1.LeadStage.VISITA_REALIZADA, client_1.LeadStage.NEGOCIACION, client_1.LeadStage.GANADO];
const REPLIED = [client_1.CommentStatus.DM_SENT, client_1.CommentStatus.REPLIED];
let LeadReportsService = class LeadReportsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async summary(fromIso, toIso) {
        const to = toIso ? new Date(toIso) : new Date();
        const from = fromIso ? new Date(fromIso) : new Date(to.getTime() - 30 * 86400_000);
        const inRange = { firstContactAt: { gte: from, lte: to } };
        const [byChannel, byStage, byDay, comments, appointments, topPostsRaw, topKeywords, firstResponse, unattended, byAdvisorRaw, totalLeads] = await Promise.all([
            this.prisma.lead.groupBy({ by: ['source'], where: inRange, _count: { _all: true } }),
            this.prisma.lead.groupBy({ by: ['stage'], where: inRange, _count: { _all: true } }),
            this.prisma.$queryRaw `
          SELECT to_char((first_contact_at AT TIME ZONE 'America/Guayaquil')::date, 'YYYY-MM-DD') AS day, count(*)::int AS total
          FROM leads WHERE first_contact_at BETWEEN ${from} AND ${to}
          GROUP BY 1 ORDER BY 1`,
            this.prisma.socialComment.groupBy({ by: ['platform', 'status'], where: { commentedAt: { gte: from, lte: to } }, _count: { _all: true } }),
            this.prisma.appointment.groupBy({ by: ['status'], where: { createdAt: { gte: from, lte: to } }, _count: { _all: true } }),
            this.prisma.lead.groupBy({
                by: ['socialPostId'], where: { ...inRange, socialPostId: { not: null } },
                _count: { _all: true }, orderBy: { _count: { socialPostId: 'desc' } }, take: 10,
            }),
            this.prisma.socialComment.groupBy({
                by: ['matchedKeyword'], where: { commentedAt: { gte: from, lte: to }, matchedKeyword: { not: null } },
                _count: { _all: true }, orderBy: { _count: { matchedKeyword: 'desc' } }, take: 10,
            }),
            this.prisma.$queryRaw `
          SELECT source::text AS source,
                 avg(extract(epoch FROM (first_response_at - first_contact_at)) / 60)::float AS avg_min,
                 percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (first_response_at - first_contact_at)) / 60)::float AS median_min,
                 count(*)::int AS n
          FROM leads
          WHERE first_response_at IS NOT NULL AND first_contact_at BETWEEN ${from} AND ${to}
          GROUP BY 1`,
            this.prisma.lead.count({
                where: { stage: { in: OPEN }, firstResponseAt: null, firstContactAt: { lte: new Date(Date.now() - 2 * 3600_000) } },
            }),
            this.prisma.lead.groupBy({ by: ['assignedUserId', 'stage'], where: inRange, _count: { _all: true } }),
            this.prisma.lead.count({ where: inRange }),
        ]);
        const posts = await this.prisma.socialPost.findMany({
            where: { id: { in: topPostsRaw.map((p) => p.socialPostId).filter(Boolean) } },
            select: { id: true, platform: true, permalink: true, keywords: true, property: { select: { code: true } } },
        });
        const topPosts = topPostsRaw.map((p) => {
            const post = posts.find((x) => x.id === p.socialPostId);
            return { socialPostId: p.socialPostId, leads: p._count._all, platform: post?.platform ?? null, permalink: post?.permalink ?? null, keywords: post?.keywords ?? [], propertyCode: post?.property?.code ?? null };
        });
        const platforms = [...new Set(comments.map((c) => c.platform))];
        const commentFunnel = platforms.map((platform) => {
            const rows = comments.filter((c) => c.platform === platform);
            const sum = (pred) => rows.filter((r) => pred(r.status)).reduce((a, r) => a + r._count._all, 0);
            return {
                platform,
                comments: sum(() => true),
                matched: sum((s) => s !== client_1.CommentStatus.NO_MATCH && s !== client_1.CommentStatus.IGNORED && s !== client_1.CommentStatus.EXPIRED),
                replied: sum((s) => REPLIED.includes(s)),
                failed: sum((s) => s === client_1.CommentStatus.DM_FAILED || s === client_1.CommentStatus.REPLY_FAILED),
            };
        });
        const advisorIds = [...new Set(byAdvisorRaw.map((r) => r.assignedUserId).filter((x) => !!x))];
        const users = await this.prisma.user.findMany({ where: { id: { in: advisorIds } }, select: { id: true, firstName: true, lastName: true } });
        const byAdvisor = [...new Set(byAdvisorRaw.map((r) => r.assignedUserId ?? 'none'))].map((id) => {
            const rows = byAdvisorRaw.filter((r) => (r.assignedUserId ?? 'none') === id);
            const count = (pred) => rows.filter((r) => pred(r.stage)).reduce((a, r) => a + r._count._all, 0);
            const u = users.find((x) => x.id === id);
            return {
                userId: id === 'none' ? null : id,
                name: u ? `${u.firstName} ${u.lastName}` : 'Sin asignar',
                leads: count(() => true),
                visits: count((s) => REACHED_VISIT.includes(s)),
                won: count((s) => s === client_1.LeadStage.GANADO),
                lost: count((s) => s === client_1.LeadStage.PERDIDO),
            };
        }).sort((a, b) => b.leads - a.leads);
        const stageCount = (s) => byStage.find((r) => r.stage === s)?._count._all ?? 0;
        return {
            range: { from, to },
            totals: {
                leads: totalLeads,
                unattendedNow: unattended,
                appointments: appointments.reduce((a, r) => a + r._count._all, 0),
                won: stageCount(client_1.LeadStage.GANADO),
                reachedVisit: REACHED_VISIT.reduce((a, s) => a + stageCount(s), 0),
            },
            byChannel: byChannel.map((r) => ({ source: r.source, total: r._count._all })).sort((a, b) => b.total - a.total),
            byStage: Object.values(client_1.LeadStage).map((stage) => ({ stage, total: stageCount(stage) })),
            byDay,
            commentFunnel,
            appointmentsByStatus: appointments.map((r) => ({ status: r.status, total: r._count._all })),
            topPosts,
            topKeywords: topKeywords.map((k) => ({ keyword: k.matchedKeyword, total: k._count._all })),
            firstResponse,
            byAdvisor,
        };
    }
};
exports.LeadReportsService = LeadReportsService;
exports.LeadReportsService = LeadReportsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], LeadReportsService);
//# sourceMappingURL=lead-reports.service.js.map