import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import OpenAI from 'openai';
import aiConfig from './ai.config';
import {
  HANDOFF_MESSAGE_SYSTEM_PROMPT,
  REPLY_AUDITOR_SYSTEM_PROMPT,
} from './prompts/reply-auditor.prompt';

export type AuditVerdict = 'PASS' | 'FIX' | 'BLOCK';
export const AUDIT_RULES = [
  'R1',
  'R2',
  'R3',
  'R4',
  'R5',
  'R6',
  'R7',
  'R8',
] as const;

export interface AuditIssue {
  rule: string;
  quote: string;
  reason: string;
}

/** Lo que recibe el auditor (ver el prompt): la respuesta y SOLO las fuentes válidas. */
export interface ReplyAuditInput {
  respuesta: string;
  intencion: string | null;
  fuentes: {
    herramientas: unknown[];
    cliente: unknown;
    propiedad_de_interes: unknown;
    dicho_antes: string[];
  };
  mensajes_del_cliente: string[];
  pistas: string[];
}

export interface ReplyAuditResult {
  verdict: AuditVerdict;
  fixedReply: string;
  issues: AuditIssue[];
  /** Si BLOCK: mensaje para el cliente (un asesor lo contactará), redactado por la IA. */
  handoffReply: string;
  /** Si BLOCK: por qué no se pudo responder, para la nota interna del asesor. */
  advisorNote: string;
  model: string;
  latencyMs: number;
}

/** Lo mínimo para redactar el aviso de traspaso, sin la respuesta bloqueada. */
export interface HandoffMessageInput {
  nombre: string | null;
  mensajes_del_cliente: string[];
  dicho_antes: string[];
}

const AUDIT_SCHEMA = {
  name: 'reply_audit',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      verdict: { type: 'string', enum: ['PASS', 'FIX', 'BLOCK'] },
      fixed_reply: { type: 'string' },
      issues: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            rule: { type: 'string', enum: [...AUDIT_RULES] },
            quote: { type: 'string' },
            reason: { type: 'string' },
          },
          required: ['rule', 'quote', 'reason'],
        },
      },
      handoff_reply: { type: 'string' },
      advisor_note: { type: 'string' },
    },
    required: [
      'verdict',
      'fixed_reply',
      'issues',
      'handoff_reply',
      'advisor_note',
    ],
  },
} as const;

const HANDOFF_SCHEMA = {
  name: 'handoff_message',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: { message: { type: 'string' } },
    required: ['message'],
  },
} as const;

/** Texto de un campo del JSON del modelo (cualquier otro tipo cuenta como vacío). */
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Modelos de razonamiento (gpt-5.x, o-series): sin temperature, con reasoning_effort. */
const isReasoningModel = (model: string) => /^(gpt-5|o\d)/i.test(model);

/**
 * Auditor IA de las respuestas del agente de clientes. Audita contra reglas cerradas (R1–R8) y responde
 * PASS / FIX (corrección mínima) / BLOCK. No opina. Devuelve null si no está disponible (sin API key,
 * desactivado, timeout o respuesta inválida): el llamador usa entonces las reglas fijas.
 */
@Injectable()
export class ReplyAuditorAiService {
  private readonly logger = new Logger(ReplyAuditorAiService.name);
  private client: OpenAI | null = null;

  constructor(
    @Inject(aiConfig.KEY) private readonly config: ConfigType<typeof aiConfig>,
  ) {}

  isEnabled(): boolean {
    return this.config.replyAuditor.enabled;
  }

  /** Para pruebas: inyectar un cliente simulado. */
  setClient(client: OpenAI): void {
    this.client = client;
  }

  private modelFor(agentModel?: string | null): string {
    return this.config.replyAuditor.model || agentModel || this.config.model;
  }

  /** Una llamada con salida JSON estricta; null si falla o no llega a tiempo. */
  private async complete(
    model: string,
    system: string,
    user: unknown,
    schema: unknown,
    maxTokens: number,
  ): Promise<Record<string, unknown> | null> {
    this.client ??= new OpenAI({ apiKey: this.config.apiKey ?? undefined });
    const completion = await this.client.chat.completions.create(
      {
        model,
        ...(isReasoningModel(model)
          ? { reasoning_effort: 'low' as const }
          : { temperature: 0 }),
        max_completion_tokens: maxTokens,
        response_format: {
          type: 'json_schema',
          json_schema: schema as OpenAI.ResponseFormatJSONSchema['json_schema'],
        },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(user) },
        ],
      },
      // Un solo intento dentro del plazo: si no llega a tiempo, valen las reglas fijas.
      { timeout: this.config.replyAuditor.timeoutMs, maxRetries: 0 },
    );
    const raw = completion.choices[0]?.message?.content;
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  }

  async audit(
    input: ReplyAuditInput,
    agentModel?: string | null,
  ): Promise<ReplyAuditResult | null> {
    if (!this.isEnabled()) return null;
    const model = this.modelFor(agentModel);
    const started = Date.now();
    try {
      const parsed = await this.complete(
        model,
        REPLY_AUDITOR_SYSTEM_PROMPT,
        input,
        AUDIT_SCHEMA,
        2000,
      );
      if (
        !parsed ||
        !['PASS', 'FIX', 'BLOCK'].includes(String(parsed.verdict))
      ) {
        this.logger.warn('Auditor: respuesta sin veredicto válido');
        return null;
      }
      const issues = Array.isArray(parsed.issues)
        ? (parsed.issues as AuditIssue[])
        : [];
      return {
        verdict: parsed.verdict as AuditVerdict,
        fixedReply: str(parsed.fixed_reply),
        issues: issues.map((i) => ({
          rule: String(i.rule ?? ''),
          quote: String(i.quote ?? '').slice(0, 300),
          reason: String(i.reason ?? '').slice(0, 300),
        })),
        handoffReply: str(parsed.handoff_reply).trim(),
        advisorNote: str(parsed.advisor_note).trim().slice(0, 600),
        model,
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      this.logger.warn(
        `Auditor no disponible (${Date.now() - started} ms): ${error instanceof Error ? error.message : error}`,
      );
      return null;
    }
  }

  /**
   * Redacta el aviso al cliente de que un asesor lo contactará, cuando la respuesta se bloqueó sin pasar por la
   * auditoría (secreto, enlace no permitido) o el auditor no lo dio. No ve la respuesta bloqueada.
   */
  async handoffMessage(
    input: HandoffMessageInput,
    agentModel?: string | null,
  ): Promise<string | null> {
    if (!this.isEnabled()) return null;
    try {
      const parsed = await this.complete(
        this.modelFor(agentModel),
        HANDOFF_MESSAGE_SYSTEM_PROMPT,
        input,
        HANDOFF_SCHEMA,
        400,
      );
      const message = str(parsed?.message).trim();
      return message || null;
    } catch (error) {
      this.logger.warn(
        `No se pudo redactar el aviso de traspaso: ${error instanceof Error ? error.message : error}`,
      );
      return null;
    }
  }
}
