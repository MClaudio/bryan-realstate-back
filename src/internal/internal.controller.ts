import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { IntegrationSource } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { HeartbeatDto, InboundCommentDto, InboundEventDto } from './dto/inbound-event.dto';
import { InboundQueueService } from './inbound-queue.service';
import { IntegrationEventsService } from './integration-events.service';
import { InternalAuthGuard } from './internal-auth.guard';

/**
 * API interna para n8n: /api/internal/*. Autenticada con JWT corto atado a método/ruta/body
 * (InternalAuthGuard) y bloqueada en nginx para el dominio público. Responde rápido y procesa en
 * segundo plano. Evolution tiene su propio endpoint en lead-capture (decide Polo / cliente al vuelo).
 */
@Controller('internal')
@UseGuards(InternalAuthGuard)
export class InternalController {
  constructor(
    private readonly events: IntegrationEventsService,
    private readonly queue: InboundQueueService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('inbound/comment')
  @HttpCode(202)
  inboundComment(@Body() dto: InboundCommentDto) {
    return this.accept(dto.source, dto);
  }

  @Post('inbound/chatwoot')
  @HttpCode(202)
  inboundChatwoot(@Body() dto: InboundEventDto) {
    return this.accept(IntegrationSource.CHATWOOT, dto);
  }

  @Post('integrations/heartbeat')
  @HttpCode(200)
  async heartbeat(@Body() dto: HeartbeatDto) {
    const data = {
      lastEventAt: dto.lastEventAt ? new Date(dto.lastEventAt) : undefined,
      lastError: dto.lastError ?? null,
      credentialExpiresAt: dto.credentialExpiresAt
        ? new Date(dto.credentialExpiresAt)
        : undefined,
      meta: (dto.meta as object | undefined) ?? undefined,
      reportedAt: new Date(),
    };
    await this.prisma.integrationStatus.upsert({
      where: { source: dto.source },
      create: { source: dto.source, ...data },
      update: data,
    });
    return { ok: true };
  }

  private async accept(source: IntegrationSource, dto: InboundEventDto) {
    const { event, isNew } = await this.events.record({
      source,
      eventId: dto.eventId,
      type: dto.type,
      data: dto.data,
      occurredAt: dto.occurredAt,
    });
    if (isNew) await this.queue.enqueue(event);
    return { accepted: true, duplicate: !isNew, id: event.id };
  }
}
