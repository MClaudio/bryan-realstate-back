import { registerAs } from '@nestjs/config';

/** Tareas acotadas del backend: contactos, criterios, descripciones y avisos. */
export const DEFAULT_TASK_MODEL = 'gpt-6-luna';
/** Agente de clientes y auditor de sus respuestas. */
export const DEFAULT_AGENT_MODEL = 'gpt-6.1-terra';

/**
 * Configuración del modelo GPT usado por el backend.
 * Todos los valores se pueden sobreescribir desde variables de entorno.
 */
export interface AiConfig {
  apiKey: string | null;
  model: string;
  temperature: number;
  maxOutputTokens: number;
  timeoutMs: number;
  maxRetries: number;
  contactParser: {
    enabled: boolean;
    concurrency: number;
    defaultCountry: string;
  };
  propertyDescription: {
    enabled: boolean;
    /** Algo más alta que la del parser: redacción más natural, sin salir de los datos. */
    temperature: number;
    maxOutputTokens: number;
    /** Generar automáticamente al guardar si ambas descripciones están vacías. */
    autoGenerateOnSave: boolean;
  };
  /** Extracción de criterios de clientes (solo para textos que las reglas no resuelven). */
  criteria: {
    enabled: boolean;
    model: string;
    temperature: number;
    maxOutputTokens: number;
    /** Clientes ambiguos por llamada. */
    batchSize: number;
    timeoutMs: number;
  };
  /** Auditor de las respuestas del agente de clientes (audita contra reglas fijas; no opina). */
  replyAuditor: {
    enabled: boolean;
    /** Vacío = el modelo del agente (Configuración → Agente IA). */
    model: string | null;
    timeoutMs: number;
  };
  /** Nota interna del traspaso: describe las imágenes del cliente y resume la conversación. */
  handoffNote: {
    enabled: boolean;
    model: string;
    /** Debe aceptar imágenes. */
    visionModel: string;
    timeoutMs: number;
  };
}

const toNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(parsed)
    ? parsed
    : fallback;
};

const toBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined || value === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
};

export default registerAs('ai', (): AiConfig => {
  const apiKey = process.env.OPENAI_API_KEY?.trim() || null;

  return {
    apiKey,
    model: process.env.OPENAI_MODEL?.trim() || DEFAULT_TASK_MODEL,
    temperature: toNumber(process.env.OPENAI_TEMPERATURE, 0),
    maxOutputTokens: toNumber(process.env.OPENAI_MAX_OUTPUT_TOKENS, 600),
    timeoutMs: toNumber(process.env.OPENAI_TIMEOUT_MS, 20_000),
    maxRetries: toNumber(process.env.OPENAI_MAX_RETRIES, 2),
    contactParser: {
      // Sin API key la IA queda desactivada y se usa el flujo tradicional.
      enabled:
        Boolean(apiKey) &&
        toBoolean(process.env.AI_CONTACT_PARSER_ENABLED, true),
      concurrency: Math.max(
        1,
        toNumber(process.env.AI_CONTACT_PARSER_CONCURRENCY, 4),
      ),
      defaultCountry: (
        process.env.AI_DEFAULT_PHONE_COUNTRY?.trim() || 'EC'
      ).toUpperCase(),
    },
    propertyDescription: {
      enabled:
        Boolean(apiKey) &&
        toBoolean(process.env.AI_PROPERTY_DESCRIPTION_ENABLED, true),
      temperature: toNumber(process.env.OPENAI_DESCRIPTION_TEMPERATURE, 0.4),
      maxOutputTokens: toNumber(
        process.env.OPENAI_DESCRIPTION_MAX_OUTPUT_TOKENS,
        1500,
      ),
      autoGenerateOnSave: toBoolean(
        process.env.AI_PROPERTY_DESCRIPTION_AUTO_ON_SAVE,
        true,
      ),
    },
    criteria: {
      // Sin IA el extractor sigue funcionando solo con reglas.
      enabled:
        Boolean(apiKey) && toBoolean(process.env.AI_CRITERIA_ENABLED, true),
      model:
        process.env.OPENAI_CRITERIA_MODEL?.trim() ||
        process.env.OPENAI_MODEL?.trim() ||
        DEFAULT_TASK_MODEL,
      temperature: toNumber(process.env.OPENAI_CRITERIA_TEMPERATURE, 0),
      maxOutputTokens: toNumber(
        process.env.OPENAI_CRITERIA_MAX_OUTPUT_TOKENS,
        4000,
      ),
      batchSize: Math.max(1, toNumber(process.env.AI_CRITERIA_BATCH_SIZE, 20)),
      timeoutMs: toNumber(process.env.OPENAI_CRITERIA_TIMEOUT_MS, 60_000),
    },
    replyAuditor: {
      // Sin IA (o si falla) se usan las reglas fijas de reply-validator.ts.
      enabled:
        Boolean(apiKey) &&
        toBoolean(process.env.AI_REPLY_AUDITOR_ENABLED, true),
      model: process.env.OPENAI_AUDITOR_MODEL?.trim() || null,
      timeoutMs: toNumber(process.env.AI_REPLY_AUDITOR_TIMEOUT_MS, 8_000),
    },
    handoffNote: {
      // Sin IA la conversación pasa igual: la nota lleva el motivo y los mensajes del cliente.
      enabled:
        Boolean(apiKey) && toBoolean(process.env.AI_HANDOFF_NOTE_ENABLED, true),
      model: process.env.OPENAI_MODEL?.trim() || DEFAULT_TASK_MODEL,
      visionModel: process.env.OPENAI_VISION_MODEL?.trim() || DEFAULT_TASK_MODEL,
      // n8n corta /handoff a los 20 s: el resumen debe caber con margen.
      timeoutMs: toNumber(process.env.AI_HANDOFF_NOTE_TIMEOUT_MS, 8_000),
    },
  };
});
