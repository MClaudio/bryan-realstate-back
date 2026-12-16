import { createHash } from 'crypto';
import * as jwt from 'jsonwebtoken';

/**
 * Autenticación de las llamadas n8n → backend (/api/internal/*).
 *
 * n8n firma un JWT HS256 con el nodo **JWT** (credencial "JWT Auth" con N8N_HMAC_SECRET, cifrada en
 * n8n; el secreto nunca queda en el JSON del flujo) y lo envía en `Authorization: Bearer <token>`.
 *
 * Claims obligatorios:
 *   iss = "n8n", aud = "bryan-internal", iat, exp (≤ 5 min de vida), jti (único → anti-replay),
 *   m   = método HTTP ("POST"),
 *   p   = ruta con query tal como llega al backend ("/api/internal/inbound/evolution"),
 *   bh  = sha256 hex del body crudo (n8n envía el body como texto "raw" con el mismo string hasheado).
 */
export const INTERNAL_AUDIENCE = 'bryan-internal';
export const INTERNAL_ISSUER = 'n8n';
export const MAX_TOKEN_LIFETIME_SECONDS = 300;

export interface InternalClaims {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
  m: string;
  p: string;
  bh: string;
}

export const sha256Hex = (data: Buffer | string): string =>
  createHash('sha256').update(data).digest('hex');

/** Firma un token como lo haría n8n (uso en pruebas y en scripts de diagnóstico). */
export const signInternalToken = (
  secret: string,
  method: string,
  path: string,
  rawBody: Buffer | string,
  opts: { jti?: string; iat?: number; lifetime?: number } = {},
): string => {
  const iat = opts.iat ?? Math.floor(Date.now() / 1000);
  const payload: InternalClaims = {
    iss: INTERNAL_ISSUER,
    aud: INTERNAL_AUDIENCE,
    iat,
    exp: iat + (opts.lifetime ?? 60),
    jti: opts.jti ?? `jti-${Math.random().toString(36).slice(2)}${Date.now()}`,
    m: method.toUpperCase(),
    p: path,
    bh: sha256Hex(rawBody),
  };
  // iat va en el payload (jsonwebtoken lo respeta); exp también, sin expiresIn.
  return jwt.sign(payload, secret, { algorithm: 'HS256' });
};
