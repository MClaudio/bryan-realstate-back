import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  LeadChannel,
  MessageDirection,
  MessageSender,
} from '@prisma/client';
import type Redis from 'ioredis';
import sharp from 'sharp';
import { FilesService } from '../files/files.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { EvolutionProcessor } from '../lead-capture/evolution.processor';
import { OFFERABLE_PROPERTY } from '../lead-capture/keyword-matcher.service';
import { IMAGE_LABEL } from '../lead-capture/message-images';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { AgentToolsService } from './agent-tools.service';
import type { ConversationClaims } from './conversation-token';
import { propertyVideoUrl } from './property-video';

/** Fotos como máximo en una respuesta, en el orden de la ficha. */
export const MAX_PHOTOS = 10;
const PHOTO_MAX_PX = 1600;
/** Cubre el turno completo: el agente, el auditor y el envío de todas las fotos. */
const TTL_SECONDS = 600;

const mediaKey = (cid: string) => `bre:agent-media:${cid}`;
const turnOf = (claims: ConversationClaims) => (claims.mids ?? []).join(',');

/** Fotos que se enviarán después del texto de este turno. */
interface PendingPhotos {
  turn: string;
  code: string;
  fileIds: string[];
  sent: number;
}

/**
 * Fotos y video de una propiedad para el cliente. El agente solo los pide: las fotos quedan preparadas en Redis y
 * BRE-31 las envía una por una después del texto, si la respuesta pasó el auditor. Así ni el modelo ni n8n
 * reciben enlaces del almacenamiento.
 */
@Injectable()
export class AgentMediaService {
  private readonly logger = new Logger(AgentMediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly core: CaptureCoreService,
    private readonly evolution: EvolutionProcessor,
    private readonly tools: AgentToolsService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async request(
    claims: ConversationClaims,
    input: { codigo: string; tipo: 'fotos' | 'video' },
  ): Promise<{ ok: boolean; nota: string; cantidad?: number; enlace?: string }> {
    const property = await this.prisma.property.findFirst({
      where: {
        ...OFFERABLE_PROPERTY,
        code: { equals: input.codigo.trim(), mode: 'insensitive' },
      },
      select: {
        id: true,
        code: true,
        facebookUrl: true,
        tiktokUrl: true,
        files: {
          where: { fileType: 'image' },
          orderBy: { sortOrder: 'asc' },
          take: MAX_PHOTOS,
          select: { fileId: true },
        },
      },
    });
    if (!property)
      return {
        ok: false,
        nota: 'Esa propiedad no está en venta o el código no es correcto: no envíes material. Búscala con buscar_propiedades.',
      };
    return input.tipo === 'video'
      ? this.video(property)
      : this.photos(claims, property);
  }

  private video(property: {
    facebookUrl: string | null;
    tiktokUrl: string | null;
    files: unknown[];
  }) {
    const enlace = propertyVideoUrl(property);
    if (enlace)
      return {
        ok: true,
        enlace,
        nota: 'Escribe este enlace tal cual en tu respuesta, una sola vez.',
      };
    return {
      ok: false,
      nota: property.files.length
        ? 'Esta propiedad no tiene video. Dilo y ofrece enviarle las fotos.'
        : 'Esta propiedad no tiene video ni fotos cargadas: usa pasar_a_vendedor con el motivo "pide video y no hay material cargado".',
    };
  }

  private async photos(
    claims: ConversationClaims,
    property: { code: string; files: { fileId: string }[] },
  ) {
    if (!property.files.length)
      return {
        ok: false,
        nota: 'Esta propiedad no tiene fotos cargadas: no prometas enviarlas. Usa pasar_a_vendedor con el motivo "pide fotos y no hay cargadas".',
      };
    const pending: PendingPhotos = {
      turn: turnOf(claims),
      code: property.code,
      fileIds: property.files.map((f) => f.fileId),
      sent: 0,
    };
    // NX: el modelo puede pedir las de dos propiedades a la vez y no se pueden mezclar.
    const saved = await this.redis.set(
      mediaKey(claims.cid),
      JSON.stringify(pending),
      'EX',
      TTL_SECONDS,
      'NX',
    );
    if (saved !== 'OK') {
      const current = await this.load(claims);
      if (current && current.code !== property.code)
        return {
          ok: false,
          nota: 'Se envían las fotos de una propiedad a la vez y ya están listas las de otra. Pregúntale si después quiere ver también las de esta.',
        };
      await this.save(claims, pending);
    }
    return {
      ok: true,
      cantidad: pending.fileIds.length,
      nota: 'Las fotos se envían solas después de tu mensaje. Escribe una frase corta que las acompañe, sin enlaces.',
    };
  }

  /** Cuántas fotos acompañan la respuesta de este turno. */
  async pendingPhotos(claims: ConversationClaims): Promise<number> {
    return (await this.load(claims))?.fileIds.length ?? 0;
  }

  async discard(claims: ConversationClaims): Promise<void> {
    await this.redis.del(mediaKey(claims.cid)).catch(() => undefined);
  }

  /** Una foto lista para enviar. JPEG siempre: WhatsApp no acepta WebP ni HEIC como imagen. */
  async photo(
    claims: ConversationClaims,
    index: number,
  ): Promise<{
    ok: boolean;
    base64?: string;
    mimeType?: string;
    fileName?: string;
  }> {
    const fileId = (await this.load(claims))?.fileIds[index];
    if (!fileId) return { ok: false };
    try {
      const file = await this.prisma.file.findUnique({
        where: { id: fileId },
        select: { id: true, path: true },
      });
      const raw = file ? await this.files.getFileBuffer(file) : null;
      if (!raw) return { ok: false };
      const jpeg = await sharp(raw)
        .rotate()
        .resize(PHOTO_MAX_PX, PHOTO_MAX_PX, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: 80 })
        .toBuffer();
      return {
        ok: true,
        base64: jpeg.toString('base64'),
        mimeType: 'image/jpeg',
        fileName: `foto-${index + 1}.jpg`,
      };
    } catch (error) {
      this.logger.warn(
        `No se pudo preparar la foto ${fileId}: ${error instanceof Error ? error.message : error}`,
      );
      return { ok: false };
    }
  }

  /**
   * BRE-31 informa cada foto: con el id del mensaje si salió, sin él si falló. Registrarla evita que su eco por
   * Evolution parezca una respuesta del asesor y pause al asistente. Si no salió ninguna, se avisa a un asesor.
   */
  async sent(
    claims: ConversationClaims,
    input: { index: number; messageId?: string },
  ): Promise<{ ok: boolean; nota_interna: string | null }> {
    const pending = await this.load(claims);
    if (input.messageId) {
      await this.register(claims, input.messageId, pending);
      if (pending) {
        pending.sent += 1;
        await this.save(claims, pending);
      }
    }
    const isLast = !!pending && input.index >= pending.fileIds.length - 1;
    if (!isLast) return { ok: true, nota_interna: null };
    await this.discard(claims);
    if (pending.sent) return { ok: true, nota_interna: null };
    const { nota_interna } = await this.tools.handoff(
      claims,
      'no se pudieron enviar las fotos que pidió el cliente',
      undefined,
      false,
      null,
      'El cliente pidió fotos y el asistente le dijo que se las enviaba, pero el envío falló. Hay que mandárselas a mano.',
    );
    return { ok: true, nota_interna };
  }

  private async register(
    claims: ConversationClaims,
    messageId: string,
    pending: PendingPhotos | null,
  ): Promise<void> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: claims.cid },
      select: { channel: true, externalThreadId: true },
    });
    if (!conversation) return;
    const byEvolution =
      conversation.channel === LeadChannel.WHATSAPP_ASESOR ||
      conversation.channel === LeadChannel.WHATSAPP_ADMIN;
    if (!byEvolution) {
      await this.core.addMessage({
        conversationId: claims.cid,
        externalId: `cw:${messageId}`,
        direction: MessageDirection.OUT,
        senderType: MessageSender.BOT,
        content: IMAGE_LABEL,
        attachments: [{ type: 'image' }],
        sentAt: new Date(),
      });
      return;
    }
    // El hilo de Evolution es "instancia:teléfono".
    const cut = conversation.externalThreadId.lastIndexOf(':');
    const total = pending?.fileIds.length ?? 0;
    await this.evolution.registerOutbound({
      instance: conversation.externalThreadId.slice(0, cut),
      phone: conversation.externalThreadId.slice(cut + 1),
      messageId,
      text: IMAGE_LABEL,
      mediaType: 'image',
      senderType: 'BOT',
      // En Chatwoot (espejo de texto) basta una línea por envío.
      mirrorText:
        pending && !pending.sent
          ? `📷 El asistente le envió ${total === 1 ? '1 foto' : `${total} fotos`} de la propiedad`
          : null,
    });
  }

  /** Solo las de este turno: las que dejó un turno anterior que falló no se envían. */
  private async load(
    claims: ConversationClaims,
  ): Promise<PendingPhotos | null> {
    const raw = await this.redis.get(mediaKey(claims.cid)).catch(() => null);
    if (!raw) return null;
    try {
      const pending = JSON.parse(raw) as PendingPhotos;
      return pending.turn === turnOf(claims) ? pending : null;
    } catch {
      return null;
    }
  }

  private async save(
    claims: ConversationClaims,
    pending: PendingPhotos,
  ): Promise<void> {
    await this.redis.set(
      mediaKey(claims.cid),
      JSON.stringify(pending),
      'EX',
      TTL_SECONDS,
    );
  }
}
