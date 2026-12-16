import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

/**
 * Cifrado de claves y tokens de terceros (Google, Meta, TikTok, WhatsApp) antes de guardarlos.
 *
 * AES-256-GCM con un IV aleatorio por valor. Formato guardado: `v1:<iv>:<tag>:<cifrado>` (base64url).
 * GCM autentica el contenido: un valor alterado en la base de datos falla al descifrar.
 * La clave vive solo en el `.env` (`CREDENTIALS_ENCRYPTION_KEY`); sin ella, lo guardado no se puede leer.
 */
export const ENCRYPTED_PREFIX = 'v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

/** Lee la clave: 32 bytes en base64/base64url o 64 caracteres hexadecimales. null si no es válida. */
export function parseEncryptionKey(raw: unknown): Buffer | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (/^[0-9a-f]{64}$/i.test(value)) return Buffer.from(value, 'hex');
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return bytes.length === 32 ? bytes : null;
}

const b64u = (buf: Buffer) => buf.toString('base64url');
const fromB64u = (text: string) => Buffer.from(text, 'base64url');

export const isEncrypted = (value: string | null | undefined): boolean =>
  typeof value === 'string' && value.startsWith(ENCRYPTED_PREFIX);

export class CredentialsCrypto {
  /**
   * @param key clave actual.
   * @param previousKey clave anterior (rotación): solo se usa para descifrar valores viejos.
   */
  constructor(
    private readonly key: Buffer,
    private readonly previousKey: Buffer | null = null,
  ) {
    if (key.length !== 32) throw new Error('La clave de cifrado debe tener 32 bytes.');
  }

  encrypt(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${ENCRYPTED_PREFIX}${b64u(iv)}:${b64u(tag)}:${b64u(data)}`;
  }

  /** Descifra con la clave actual y, si falla, con la anterior. Lanza si el valor fue alterado. */
  decrypt(value: string): string {
    const result = this.tryDecrypt(value);
    if (result === null) {
      throw new Error('No se pudo descifrar la credencial (clave distinta o valor alterado).');
    }
    return result.plain;
  }

  /** true si el valor se cifró con la clave anterior y conviene volver a cifrarlo con la actual. */
  usesPreviousKey(value: string): boolean {
    return this.tryDecrypt(value)?.withPrevious ?? false;
  }

  encryptJson(value: unknown): string {
    return this.encrypt(JSON.stringify(value ?? null));
  }

  decryptJson<T>(value: string | null | undefined, fallback: T): T {
    if (!value) return fallback;
    return JSON.parse(this.decrypt(value)) as T;
  }

  private tryDecrypt(value: string): { plain: string; withPrevious: boolean } | null {
    if (!isEncrypted(value)) return null;
    const parts = value.slice(ENCRYPTED_PREFIX.length).split(':');
    if (parts.length !== 3) return null;
    const [iv, tag, data] = parts.map(fromB64u);
    for (const [key, withPrevious] of [
      [this.key, false],
      [this.previousKey, true],
    ] as const) {
      if (!key) continue;
      try {
        const decipher = createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(tag);
        const plain = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
        return { plain, withPrevious };
      } catch {
        // clave equivocada o valor alterado: se prueba la siguiente
      }
    }
    return null;
  }
}
