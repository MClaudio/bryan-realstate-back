import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { IntegrationSource, SocialPlatform } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { InboundQueueService } from '../internal/inbound-queue.service';
import { IntegrationEventsService } from '../internal/integration-events.service';
import { InternalAuthGuard } from '../internal/internal-auth.guard';
import { InboundEvolutionDto, OutboundEvolutionMessageDto } from './dto/evolution.dto';
import { EvolutionProcessor, FROM_ME_DELAY_MS } from './evolution.processor';

class ActivePostsDto {
  @IsEnum(SocialPlatform) platform!: SocialPlatform;
}

/** Endpoints internos de captación para n8n (JWT interno + solo red interna). */
@Controller('internal')
@UseGuards(InternalAuthGuard)
export class LeadCaptureInternalController {
  constructor(
    private readonly events: IntegrationEventsService,
    private readonly queue: InboundQueueService,
    private readonly evolution: EvolutionProcessor,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Mensaje de Evolution (BRE-35 y BRE-37). Responde en el momento la ruta que debe seguir n8n:
   *   polo    → reenviar a Polo (remitente ADMIN verificado en la línea ADMIN)
   *   client  → nada más: el backend lo captura y (fase 3) responde el agente
   *   ignored → nada (grupo, difusión, lista negra, línea desconocida…)
   */
  @Post('inbound/evolution')
  @HttpCode(200)
  async inboundEvolution(@Body() dto: InboundEvolutionDto) {
    const decision = await this.evolution.decideRoute(dto.data);

    if (decision.route !== 'client') {
      // Se registra solo la huella (idempotencia y auditoría), sin el contenido del mensaje.
      const { event } = await this.events.record({
        source: IntegrationSource.EVOLUTION,
        eventId: dto.eventId,
        type: dto.type,
        data: {
          instance: dto.data.instance,
          route: decision.route,
          reason: decision.reason ?? null,
        },
        occurredAt: dto.occurredAt,
      });
      await this.events.markProcessed(event.id, 'IGNORED');
      return { route: decision.route, reason: decision.reason };
    }

    const { event, isNew } = await this.events.record({
      source: IntegrationSource.EVOLUTION,
      eventId: dto.eventId,
      type: dto.type,
      data: dto.data as unknown as Record<string, unknown>,
      occurredAt: dto.occurredAt,
    });
    if (isNew) {
      await this.queue.enqueue(event, dto.data.fromMe ? FROM_ME_DELAY_MS : 0);
    }
    return { route: 'client', duplicate: !isNew };
  }

  /**
   * Publicaciones activas y vigentes de una plataforma (BRE-12 consulta SOLO estos videos de TikTok).
   * Devuelve ids, no datos de clientes.
   */
  @Post('social-posts/active')
  @HttpCode(200)
  async activePosts(@Body() dto: ActivePostsDto) {
    const now = new Date();
    const posts = await this.prisma.socialPost.findMany({
      where: {
        platform: dto.platform,
        isActive: true,
        autoReplyEnabled: true,
        externalPostId: { not: null },
        propertyId: { not: null },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
      select: { externalPostId: true, permalink: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { posts };
  }

  /** n8n informa un mensaje que envió por Evolution (bot o asesor desde Chatwoot). */
  @Post('messages/outbound')
  @HttpCode(200)
  outbound(@Body() dto: OutboundEvolutionMessageDto) {
    return this.evolution.registerOutbound(dto);
  }
}
