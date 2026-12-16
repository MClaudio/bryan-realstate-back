import { Injectable } from '@nestjs/common';
import { WhatsappLine, WhatsappLineCode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const CACHE_MS = 30_000;

/** Catálogo de las 3 líneas de WhatsApp (sin secretos), con caché corta. */
@Injectable()
export class WhatsappLinesService {
  private cache: { at: number; lines: WhatsappLine[] } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async all(): Promise<WhatsappLine[]> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.lines;
    const lines = await this.prisma.whatsappLine.findMany({ orderBy: { code: 'asc' } });
    this.cache = { at: Date.now(), lines };
    return lines;
  }

  invalidate(): void {
    this.cache = null;
  }

  async byInstance(instance: string): Promise<WhatsappLine | null> {
    const lines = await this.all();
    return lines.find((l) => l.evolutionInstance === instance) ?? null;
  }

  async byCode(code: WhatsappLineCode): Promise<WhatsappLine | null> {
    const lines = await this.all();
    return lines.find((l) => l.code === code) ?? null;
  }

  async byChatwootInbox(inboxId: number): Promise<WhatsappLine | null> {
    const lines = await this.all();
    return lines.find((l) => l.chatwootInboxId === inboxId) ?? null;
  }
}
