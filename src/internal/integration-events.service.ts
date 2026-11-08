import { Injectable } from '@nestjs/common';
import {
  IntegrationEvent,
  IntegrationEventStatus,
  IntegrationSource,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { sanitizePayload } from './sanitize-payload';

export interface RecordEventInput {
  source: IntegrationSource;
  eventId: string;
  type: string;
  data: Record<string, unknown>;
  occurredAt?: string;
}

export interface RecordEventResult {
  event: IntegrationEvent;
  /** false si el evento ya existía (reintento de Meta/Chatwoot/Evolution o doble entrega). */
  isNew: boolean;
}

@Injectable()
export class IntegrationEventsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Inserta el evento una sola vez por (source, eventId). */
  async record(input: RecordEventInput): Promise<RecordEventResult> {
    const payload = sanitizePayload({
      ...input.data,
      ...(input.occurredAt ? { occurredAt: input.occurredAt } : {}),
    }) as Prisma.InputJsonValue;
    try {
      const event = await this.prisma.integrationEvent.create({
        data: {
          source: input.source,
          eventId: input.eventId,
          type: input.type,
          payload,
        },
      });
      return { event, isNew: true };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const event = await this.prisma.integrationEvent.findUniqueOrThrow({
          where: {
            source_eventId: { source: input.source, eventId: input.eventId },
          },
        });
        return { event, isNew: false };
      }
      throw error;
    }
  }

  markProcessed(id: string, status: IntegrationEventStatus = 'PROCESSED') {
    return this.prisma.integrationEvent.update({
      where: { id },
      data: { status, processedAt: new Date(), error: null },
    });
  }

  markFailed(id: string, error: string, final: boolean) {
    return this.prisma.integrationEvent.update({
      where: { id },
      data: {
        status: final ? 'DEAD' : 'FAILED',
        attempts: { increment: 1 },
        error: error.slice(0, 2000),
      },
    });
  }

  findById(id: string) {
    return this.prisma.integrationEvent.findUnique({ where: { id } });
  }
}
