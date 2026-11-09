import { Injectable } from '@nestjs/common';
import { CommentStatus, LeadStage, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const OPEN: LeadStage[] = [LeadStage.NUEVO, LeadStage.CONTACTADO, LeadStage.INTERESADO, LeadStage.CITA_AGENDADA, LeadStage.VISITA_REALIZADA, LeadStage.NEGOCIACION];
const REACHED_VISIT: LeadStage[] = [LeadStage.CITA_AGENDADA, LeadStage.VISITA_REALIZADA, LeadStage.NEGOCIACION, LeadStage.GANADO];
const REPLIED: CommentStatus[] = [CommentStatus.DM_SENT, CommentStatus.REPLIED];

/** Reportes de captación (rango por fecha de primer contacto, hora de Ecuador). */
@Injectable()
export class LeadReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(fromIso?: string, toIso?: string) {
    const to = toIso ? new Date(toIso) : new Date();
    const from = fromIso ? new Date(fromIso) : new Date(to.getTime() - 30 * 86400_000);
    const inRange: Prisma.LeadWhereInput = { firstContactAt: { gte: from, lte: to } };

    const [byChannel, byStage, byDay, comments, appointments, topPostsRaw, topKeywords, firstResponse, unattended, byAdvisorRaw, totalLeads] =
      await Promise.all([
        this.prisma.lead.groupBy({ by: ['source'], where: inRange, _count: { _all: true } }),
        this.prisma.lead.groupBy({ by: ['stage'], where: inRange, _count: { _all: true } }),
        this.prisma.$queryRaw<{ day: string; total: number }[]>`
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
        this.prisma.$queryRaw<{ source: string; avg_min: number | null; median_min: number | null; n: number }[]>`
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

    // Publicaciones con más leads
    const posts = await this.prisma.socialPost.findMany({
      where: { id: { in: topPostsRaw.map((p) => p.socialPostId!).filter(Boolean) } },
      select: { id: true, platform: true, permalink: true, keywords: true, property: { select: { code: true } } },
    });
    const topPosts = topPostsRaw.map((p) => {
      const post = posts.find((x) => x.id === p.socialPostId);
      return { socialPostId: p.socialPostId, leads: p._count._all, platform: post?.platform ?? null, permalink: post?.permalink ?? null, keywords: post?.keywords ?? [], propertyCode: post?.property?.code ?? null };
    });

    // Embudo de comentarios por plataforma
    const platforms = [...new Set(comments.map((c) => c.platform))];
    const commentFunnel = platforms.map((platform) => {
      const rows = comments.filter((c) => c.platform === platform);
      const sum = (pred: (s: CommentStatus) => boolean) => rows.filter((r) => pred(r.status)).reduce((a, r) => a + r._count._all, 0);
      return {
        platform,
        comments: sum(() => true),
        matched: sum((s) => s !== CommentStatus.NO_MATCH && s !== CommentStatus.IGNORED && s !== CommentStatus.EXPIRED),
        replied: sum((s) => REPLIED.includes(s)),
        failed: sum((s) => s === CommentStatus.DM_FAILED || s === CommentStatus.REPLY_FAILED),
      };
    });

    // Rendimiento por asesor
    const advisorIds = [...new Set(byAdvisorRaw.map((r) => r.assignedUserId).filter((x): x is string => !!x))];
    const users = await this.prisma.user.findMany({ where: { id: { in: advisorIds } }, select: { id: true, firstName: true, lastName: true } });
    const byAdvisor = [...new Set(byAdvisorRaw.map((r) => r.assignedUserId ?? 'none'))].map((id) => {
      const rows = byAdvisorRaw.filter((r) => (r.assignedUserId ?? 'none') === id);
      const count = (pred: (s: LeadStage) => boolean) => rows.filter((r) => pred(r.stage)).reduce((a, r) => a + r._count._all, 0);
      const u = users.find((x) => x.id === id);
      return {
        userId: id === 'none' ? null : id,
        name: u ? `${u.firstName} ${u.lastName}` : 'Sin asignar',
        leads: count(() => true),
        visits: count((s) => REACHED_VISIT.includes(s)),
        won: count((s) => s === LeadStage.GANADO),
        lost: count((s) => s === LeadStage.PERDIDO),
      };
    }).sort((a, b) => b.leads - a.leads);

    const stageCount = (s: LeadStage) => byStage.find((r) => r.stage === s)?._count._all ?? 0;
    return {
      range: { from, to },
      totals: {
        leads: totalLeads,
        unattendedNow: unattended,
        appointments: appointments.reduce((a, r) => a + r._count._all, 0),
        won: stageCount(LeadStage.GANADO),
        reachedVisit: REACHED_VISIT.reduce((a, s) => a + stageCount(s), 0),
      },
      byChannel: byChannel.map((r) => ({ source: r.source, total: r._count._all })).sort((a, b) => b.total - a.total),
      byStage: Object.values(LeadStage).map((stage) => ({ stage, total: stageCount(stage) })),
      byDay,
      commentFunnel,
      appointmentsByStatus: appointments.map((r) => ({ status: r.status, total: r._count._all })),
      topPosts,
      topKeywords: topKeywords.map((k) => ({ keyword: k.matchedKeyword, total: k._count._all })),
      firstResponse,
      byAdvisor,
    };
  }
}
