import { CredentialProvider } from '@prisma/client';

/** Versión de la Graph API de Meta por defecto (se puede cambiar en la configuración de Meta). */
export const DEFAULT_GRAPH_VERSION = 'v21.0';

/** Datos NO secretos de cada proveedor (columna `config`). */
export interface MetaConfig {
  appId?: string;
  graphVersion?: string;
  redirectUri?: string;
  pageId?: string;
  pageName?: string;
  igUserId?: string;
  igUsername?: string;
  webhookUrl?: string;
  webhookSubscribedAt?: string;
  /** Última prueba del panel de Webhooks de Meta que llegó al backend (no crea comentarios ni leads). */
  webhookLastTestAt?: string;
  /** Objeto y campo de esa prueba, por ejemplo "page/feed" o "instagram/comments". */
  webhookLastTestField?: string;
}
export interface MetaSecrets {
  appSecret?: string;
  webhookVerifyToken?: string;
}

export interface TikTokConfig {
  clientKey?: string;
  scopes?: string;
  redirectUri?: string;
  businessId?: string;
}
export interface TikTokSecrets {
  clientSecret?: string;
}

export interface WhatsAppConfig {
  phoneNumberId?: string;
  wabaId?: string;
  graphVersion?: string;
  displayPhoneNumber?: string;
  verifiedName?: string;
  qualityRating?: string;
}

export interface GoogleConfig {
  clientId?: string;
  redirectUri?: string;
}
export interface GoogleSecrets {
  clientSecret?: string;
}

/**
 * Campos que se pueden editar desde Configuración → Conexiones. Lo que no esté aquí se ignora
 * (evita que el frontend escriba datos que solo deben venir de Meta/TikTok, como el token o el pageId resuelto).
 */
export const EDITABLE_FIELDS: Record<CredentialProvider, { config: string[]; secrets: string[] }> = {
  // webhookVerifyToken: el mismo "Identificador de verificación" que se escribe en el panel de Webhooks de Meta.
  META: { config: ['appId', 'graphVersion', 'redirectUri', 'pageId'], secrets: ['appSecret', 'webhookVerifyToken'] },
  TIKTOK: { config: ['clientKey', 'scopes', 'redirectUri'], secrets: ['clientSecret'] },
  WHATSAPP: { config: ['phoneNumberId', 'wabaId', 'graphVersion'], secrets: [] },
  GOOGLE: { config: ['clientId', 'redirectUri'], secrets: ['clientSecret'] },
};

/** Lo que n8n recibe al pedir un token. */
export interface TokenGrant {
  provider: CredentialProvider;
  accessToken: string;
  expiresAt: string | null;
  /** Segundos que n8n puede guardarlo en Redis: mín(1 h, vencimiento − 10 min). */
  cacheTtlSeconds: number;
  extra: Record<string, string | null>;
}

/** Error de la API de un proveedor, con su código para distinguir "token inválido". */
export class ProviderApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number | string,
    readonly subcode?: number,
  ) {
    super(message);
  }

  /** Meta: 190 = token inválido o vencido. TikTok: 40104/40105 = token inválido o vencido. */
  get isInvalidToken(): boolean {
    return this.code === 190 || this.code === 40104 || this.code === 40105 || this.status === 401;
  }
}

/** "••••abcd": nunca se devuelve un secreto completo al frontend. */
export const mask = (value: string | null | undefined): string | null =>
  value ? `••••${value.slice(-4)}` : null;

export const MAX_CACHE_SECONDS = 3600;
export const CACHE_MARGIN_SECONDS = 600;

export function cacheTtl(expiresAt: Date | null, now = Date.now()): number {
  if (!expiresAt) return MAX_CACHE_SECONDS;
  const left = Math.floor((expiresAt.getTime() - now) / 1000) - CACHE_MARGIN_SECONDS;
  return Math.max(0, Math.min(MAX_CACHE_SECONDS, left));
}
