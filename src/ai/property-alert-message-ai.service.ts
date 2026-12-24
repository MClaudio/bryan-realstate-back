import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import OpenAI from 'openai';
import aiConfig from './ai.config';
import { samplingParams } from './utils/model-params';

const SYSTEM_PROMPT = `Redactas el contenido de un aviso de WhatsApp de Bryan Ulloa Real Estate (Ecuador) para un cliente al que le podría interesar una propiedad recién publicada.

Reglas OBLIGATORIAS:
- Usa SOLO los datos del JSON. No inventes ni supongas nada (ni distancias, ni vistas, ni financiamiento, ni "ideal para…" si no está en los datos).
- Las cifras (precio, áreas) se copian tal cual; precio en formato "USD 28.000"; áreas en "m²".
- 2 o 3 frases, máximo 380 caracteres, en una sola línea (sin saltos de línea).
- No saludes ni uses el nombre (la plantilla ya dice "Hola {nombre}"). No incluyas enlaces.
- Tono cálido, cercano y entusiasta, como una asesora inmobiliaria cuencana; tutea con cordialidad.
- Máximo 1 emoji, opcional.
- Termina con una pregunta suave que invite a responder (por ejemplo, si quiere conocerla o recibir más detalles).`;

const SCHEMA = {
  name: 'property_alert_message',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: { content: { type: 'string' } },
    required: ['content'],
  },
} as const;

/** Genera el texto del aviso de nueva propiedad (OpenAI). El llamador lo valida antes de usarlo. */
@Injectable()
export class PropertyAlertMessageAiService {
  private readonly logger = new Logger(PropertyAlertMessageAiService.name);
  private client: OpenAI | null = null;

  constructor(@Inject(aiConfig.KEY) private readonly config: ConfigType<typeof aiConfig>) {}

  isEnabled(): boolean {
    const flag = (process.env.AI_PROPERTY_ALERT_MESSAGE_ENABLED ?? 'true').trim().toLowerCase();
    return !!this.config.apiKey && !['false', '0', 'off', 'no'].includes(flag);
  }

  async generate(facts: Record<string, unknown>): Promise<string | null> {
    if (!this.isEnabled()) return null;
    try {
      this.client ??= new OpenAI({
        apiKey: this.config.apiKey ?? undefined,
        timeout: Math.max(this.config.timeoutMs, 30_000),
        maxRetries: this.config.maxRetries,
      });
      const completion = await this.client.chat.completions.create({
        model: this.config.model,
        ...samplingParams(this.config.model, 0.5),
        max_completion_tokens: 400,
        response_format: { type: 'json_schema', json_schema: SCHEMA as unknown as OpenAI.ResponseFormatJSONSchema['json_schema'] },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(facts) },
        ],
      });
      const raw = completion.choices[0]?.message?.content;
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { content?: string };
      return parsed.content?.trim() || null;
    } catch (error) {
      this.logger.warn(`No se pudo generar el texto del aviso: ${error instanceof Error ? error.message : error}`);
      return null;
    }
  }
}
