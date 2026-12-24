import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import OpenAI from 'openai';
import { IMAGE_KINDS, ImageKind } from '../lead-capture/message-images';
import aiConfig from './ai.config';
import {
  DESCRIBE_IMAGE_SYSTEM_PROMPT,
  HANDOFF_SUMMARY_SYSTEM_PROMPT,
} from './prompts/handoff-note.prompt';
import { samplingParams } from './utils/model-params';

export interface ImageDescription {
  kind: ImageKind;
  /** Vacía solo en los stickers. */
  description: string;
}

export interface TranscriptLine {
  de: 'cliente' | 'asistente' | 'asesor';
  texto: string;
}

const objectSchema = (name: string, properties: Record<string, unknown>) => ({
  name,
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties,
    required: Object.keys(properties),
  },
});

const IMAGE_SCHEMA = objectSchema('image_description', {
  tipo: { type: 'string', enum: [...IMAGE_KINDS] },
  descripcion: { type: 'string' },
});
const SUMMARY_SCHEMA = objectSchema('handoff_summary', {
  resumen: { type: 'string' },
});

const oneLine = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/**
 * IA para la nota interna del traspaso: describe las imágenes del cliente y resume la conversación cuando el
 * agente no lo hizo. Devuelve null si no está disponible o falla: el traspaso nunca depende de ella.
 */
@Injectable()
export class HandoffNoteAiService {
  private readonly logger = new Logger(HandoffNoteAiService.name);
  private client: OpenAI | null = null;

  constructor(
    @Inject(aiConfig.KEY) private readonly config: ConfigType<typeof aiConfig>,
  ) {}

  isEnabled(): boolean {
    return this.config.handoffNote.enabled;
  }

  /** Para pruebas: inyectar un cliente simulado. */
  setClient(client: OpenAI): void {
    this.client = client;
  }

  async describeImage(
    image: { bytes: Buffer; mime: string },
    caption?: string | null,
  ): Promise<ImageDescription | null> {
    const parsed = await this.complete(
      this.config.handoffNote.visionModel,
      DESCRIBE_IMAGE_SYSTEM_PROMPT,
      [
        {
          type: 'text',
          text: JSON.stringify({
            texto_que_acompana_la_imagen: caption?.slice(0, 500) || null,
          }),
        },
        {
          type: 'image_url',
          image_url: {
            url: `data:${image.mime};base64,${image.bytes.toString('base64')}`,
          },
        },
      ],
      IMAGE_SCHEMA,
    );
    const kind = IMAGE_KINDS.find((k) => k === parsed?.tipo);
    const description = oneLine(parsed?.descripcion, 400);
    if (!kind || (!description && kind !== 'sticker')) return null;
    return { kind, description };
  }

  async summarize(
    transcript: TranscriptLine[],
    reason: string,
  ): Promise<string | null> {
    if (!transcript.length) return null;
    const parsed = await this.complete(
      this.config.handoffNote.model,
      HANDOFF_SUMMARY_SYSTEM_PROMPT,
      JSON.stringify({ motivo: reason, conversacion: transcript }),
      SUMMARY_SCHEMA,
    );
    return oneLine(parsed?.resumen, 600) || null;
  }

  private async complete(
    model: string,
    system: string,
    user: string | OpenAI.Chat.Completions.ChatCompletionContentPart[],
    schema: OpenAI.ResponseFormatJSONSchema['json_schema'],
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) return null;
    try {
      this.client ??= new OpenAI({ apiKey: this.config.apiKey ?? undefined });
      const completion = await this.client.chat.completions.create(
        {
          model,
          ...samplingParams(model, 0),
          max_completion_tokens: 500,
          response_format: { type: 'json_schema', json_schema: schema },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        },
        // Un solo intento: hay un cliente esperando y la nota sale igual sin esto.
        { timeout: this.config.handoffNote.timeoutMs, maxRetries: 0 },
      );
      const raw = completion.choices[0]?.message?.content;
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch (error) {
      this.logger.warn(
        `IA de la nota interna no disponible: ${error instanceof Error ? error.message : error}`,
      );
      return null;
    }
  }
}
