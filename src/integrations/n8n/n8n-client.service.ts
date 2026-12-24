import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as jwt from 'jsonwebtoken';

/** Flujos de n8n que el backend invoca (path del webhook = `bre/<flujo>`). */
export type N8nFlow =
  | 'bre-11-responder-comentario-meta'
  | 'bre-13-responder-comentario-tiktok'
  | 'bre-15-listar-publicaciones'
  | 'bre-31-agente-clientes'
  | 'bre-35-polo'
  | 'bre-36-espejo-evolution'
  | 'bre-38-eliminar-conversacion'
  | 'bre-40-recordatorio-cita'
  | 'bre-43-seguimiento-lead'
  | 'bre-45-aviso-nueva-propiedad';

export interface N8nCallResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

const TOKEN_TTL_SECONDS = 60;
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Backend → n8n por la red interna de EasyPanel (N8N_INTERNAL_URL, nunca el dominio público).
 * Cada llamada lleva un JWT HS256 de 60 s con `aud` = flujo y `jti` único; los webhooks de n8n
 * usan autenticación "JWT Auth" con N8N_JWT_SECRET. El body nunca lleva claves de terceros.
 */
@Injectable()
export class N8nClientService {
  private readonly logger = new Logger(N8nClientService.name);

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return this.config.get<string>('LEAD_CAPTURE_ENABLED') === 'true';
  }

  signToken(flow: N8nFlow): string {
    const secret = this.config.get<string>('N8N_JWT_SECRET') ?? '';
    return jwt.sign({ scope: 'bre-internal' }, secret, {
      algorithm: 'HS256',
      issuer: 'bryan-backend',
      audience: flow,
      jwtid: randomUUID(),
      expiresIn: TOKEN_TTL_SECONDS,
    });
  }

  async call<T = unknown>(
    flow: N8nFlow,
    body: Record<string, unknown>,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<N8nCallResult<T>> {
    if (!this.enabled) {
      return { ok: false, status: 0, error: 'LEAD_CAPTURE_ENABLED=false' };
    }
    const base = String(this.config.get<string>('N8N_INTERNAL_URL')).replace(
      /\/+$/,
      '',
    );
    const url = `${base}/webhook/bre/${flow}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.signToken(flow)}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      let data: T | undefined;
      try {
        data = text ? (JSON.parse(text) as T) : undefined;
      } catch {
        data = undefined;
      }
      if (!res.ok) {
        this.logger.warn(`n8n ${flow} respondió ${res.status}`);
        return { ok: false, status: res.status, data, error: `HTTP ${res.status}` };
      }
      return { ok: true, status: res.status, data };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`No se pudo llamar a n8n ${flow}: ${message}`);
      return { ok: false, status: 0, error: message };
    }
  }
}
