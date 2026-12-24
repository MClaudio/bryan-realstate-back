import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { HandoffNoteAiService } from '../ai/handoff-note-ai.service';
import { EvolutionApiService } from '../lead-capture/evolution-api.service';
import {
  captionOf,
  ImageAttachment,
  imagesOf,
} from '../lead-capture/message-images';
import { PrismaService } from '../prisma/prisma.service';

/** Mensaje pendiente de responder, tal como lo carga AgentDispatchService. */
interface PendingMessage {
  id: string;
  /** cw:<id> | evo:<instancia>:<id de WhatsApp> */
  externalId: string;
  content: string | null;
  attachments: unknown;
}

interface Media {
  bytes: Buffer;
  mime: string;
}

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGES_PER_TURN = 3;
const DOWNLOAD_TIMEOUT_MS = 10_000;
/** Formatos que acepta el modelo. */
const SUPPORTED = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

/**
 * Mira las imágenes que envió el cliente y guarda en el mensaje qué se ve en cada una: la usan el agente y la nota
 * interna del traspaso. Nunca lanza: si no se puede descargar o describir, la conversación pasa igual a una persona.
 */
@Injectable()
export class IncomingImagesService {
  private readonly logger = new Logger(IncomingImagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly evolution: EvolutionApiService,
    private readonly ai: HandoffNoteAiService,
  ) {}

  /** Completa `attachments` de cada mensaje (también en memoria, para el turno en curso). */
  async describe(messages: PendingMessage[]): Promise<void> {
    if (!this.ai.isEnabled()) return;
    let left = MAX_IMAGES_PER_TURN;
    const work = messages.flatMap((message) => {
      const images = imagesOf(message.attachments)
        .filter((a) => !a.description)
        .slice(0, left);
      left -= images.length;
      return images.length ? [{ message, images }] : [];
    });
    if (!work.length) return;

    const settings = await this.prisma.leadCaptureSettings.findFirst({
      select: { chatwootBaseUrl: true },
    });
    await Promise.all(
      work.map(({ message, images }) =>
        this.describeMessage(
          message,
          images,
          settings?.chatwootBaseUrl ?? null,
        ).catch((error: unknown) =>
          this.logger.warn(
            `No se pudo describir la imagen del mensaje ${message.id}: ${error instanceof Error ? error.message : String(error)}`,
          ),
        ),
      ),
    );
  }

  private async describeMessage(
    message: PendingMessage,
    images: ImageAttachment[],
    chatwootBase: string | null,
  ): Promise<void> {
    const results = await Promise.all(
      images.map(async (image) => {
        const media = await this.download(
          message.externalId,
          image,
          chatwootBase,
        );
        if (!media) return null;
        return this.ai.describeImage(media, captionOf(message.content) || null);
      }),
    );
    if (!results.some(Boolean)) return;
    const attachments = (message.attachments as ImageAttachment[]).map((a) => {
      const found = results[images.indexOf(a)];
      return found ? { ...a, ...found } : a;
    });
    message.attachments = attachments;
    await this.prisma.message.update({
      where: { id: message.id },
      data: { attachments: attachments as unknown as Prisma.InputJsonValue },
    });
  }

  private async download(
    externalId: string,
    image: ImageAttachment,
    chatwootBase: string | null,
  ): Promise<Media | null> {
    const evo = /^evo:([^:]+):(.+)$/.exec(externalId);
    const media = evo
      ? await this.evolution.mediaBase64(evo[1], evo[2])
      : await this.fromChatwoot(image.url, chatwootBase);
    if (!media) return null;
    if (!SUPPORTED.has(media.mime) || media.bytes.length > MAX_IMAGE_BYTES)
      return null;
    return media;
  }

  /** Solo del Chatwoot configurado: la URL llega en el mensaje y no debe servir para leer otros servidores. */
  private async fromChatwoot(
    url: string | null | undefined,
    base: string | null,
  ): Promise<Media | null> {
    if (!url || !base) return null;
    let target: URL;
    try {
      target = new URL(url);
      if (target.origin !== new URL(base).origin) {
        this.logger.warn(
          `Imagen de otro servidor (${target.host}): no se descarga`,
        );
        return null;
      }
    } catch {
      return null;
    }
    const res = await fetch(target, {
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    const mime = (res.headers.get('content-type') ?? '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!res.ok || !res.body || !SUPPORTED.has(mime)) {
      await res.body?.cancel();
      return null;
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > MAX_IMAGE_BYTES) return null; // salir del bucle cancela la descarga
      chunks.push(chunk);
    }
    return { bytes: Buffer.concat(chunks), mime };
  }
}
