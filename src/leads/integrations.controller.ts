import { BadRequestException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IntegrationEventStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { InboundQueueService } from '../internal/inbound-queue.service';

/** Configuración → Integraciones: estado reportado por n8n y eventos fallidos con reintento. */
@Controller('integrations')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class IntegrationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: InboundQueueService,
  ) {}

  @Get('status')
  @RequirePermission('configuration', 'access')
  async status() {
    const since = new Date(Date.now() - 24 * 3600_000);
    const [statuses, last24h, lastEvents, failed] = await Promise.all([
      this.prisma.integrationStatus.findMany(),
      this.prisma.integrationEvent.groupBy({ by: ['source', 'status'], where: { receivedAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.integrationEvent.groupBy({ by: ['source'], _max: { receivedAt: true } }),
      this.prisma.integrationEvent.findMany({
        where: { status: { in: [IntegrationEventStatus.FAILED, IntegrationEventStatus.DEAD] } },
        orderBy: { receivedAt: 'desc' },
        take: 50,
        select: { id: true, source: true, type: true, status: true, attempts: true, error: true, receivedAt: true },
      }),
    ]);
    const sources = ['META', 'INSTAGRAM', 'WHATSAPP', 'TIKTOK', 'GOOGLE', 'CHATWOOT', 'EVOLUTION', 'N8N'] as const;
    return {
      sources: sources.map((source) => {
        const st = statuses.find((s) => s.source === source);
        const rows = last24h.filter((r) => r.source === source);
        const count = (s?: IntegrationEventStatus[]) => rows.filter((r) => !s || s.includes(r.status)).reduce((a, r) => a + r._count._all, 0);
        return {
          source,
          lastEventAt: lastEvents.find((e) => e.source === source)?._max.receivedAt ?? st?.lastEventAt ?? null,
          lastError: st?.lastError ?? null,
          credentialExpiresAt: st?.credentialExpiresAt ?? null,
          reportedAt: st?.reportedAt ?? null,
          meta: st?.meta ?? null,
          events24h: count(),
          failed24h: count([IntegrationEventStatus.FAILED, IntegrationEventStatus.DEAD]),
        };
      }),
      failed,
    };
  }

  @Post('events/:id/retry')
  @RequirePermission('configuration', 'edit')
  async retry(@Param('id', new ParseUUIDPipe()) id: string) {
    const event = await this.prisma.integrationEvent.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Evento no encontrado');
    if (event.status !== IntegrationEventStatus.FAILED && event.status !== IntegrationEventStatus.DEAD) {
      throw new BadRequestException('Solo se reintentan eventos fallidos');
    }
    const updated = await this.prisma.integrationEvent.update({
      where: { id },
      data: { status: IntegrationEventStatus.RECEIVED, error: null },
    });
    const queued = await this.queue.retry(updated);
    if (!queued) throw new BadRequestException('La cola no está activa (LEAD_CAPTURE_ENABLED=false)');
    return { ok: true };
  }
}
