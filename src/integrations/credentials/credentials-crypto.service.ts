import { Global, Injectable, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CredentialsCrypto, isEncrypted, parseEncryptionKey } from './credentials-crypto';

/**
 * Servicio de cifrado de credenciales (inyectable en todo el backend).
 * La clave se valida al arrancar en `config/env.validation.ts`: si llega aquí, es válida.
 */
@Injectable()
export class CredentialsCryptoService {
  private readonly crypto: CredentialsCrypto;

  constructor(config: ConfigService) {
    const key = parseEncryptionKey(config.get<string>('CREDENTIALS_ENCRYPTION_KEY'));
    if (!key) throw new Error('CREDENTIALS_ENCRYPTION_KEY falta o no es válida (32 bytes en base64).');
    this.crypto = new CredentialsCrypto(key, parseEncryptionKey(config.get<string>('CREDENTIALS_ENCRYPTION_KEY_OLD')));
  }

  encrypt(plain: string): string {
    return this.crypto.encrypt(plain);
  }

  encryptOrNull(plain: string | null | undefined): string | null {
    return plain ? this.crypto.encrypt(plain) : null;
  }

  decrypt(value: string): string {
    return this.crypto.decrypt(value);
  }

  /** Descifra; un valor heredado en texto plano (de antes del cifrado) se devuelve tal cual. */
  open(value: string | null | undefined): string | null {
    if (!value) return null;
    return isEncrypted(value) ? this.crypto.decrypt(value) : value;
  }

  encryptJson(value: unknown): string {
    return this.crypto.encryptJson(value);
  }

  decryptJson<T>(value: string | null | undefined, fallback: T): T {
    return this.crypto.decryptJson(value, fallback);
  }

  /** true si hay que (re)cifrar: texto plano heredado o cifrado con la clave anterior. */
  needsReencrypt(value: string | null | undefined): boolean {
    if (!value) return false;
    return !isEncrypted(value) || this.crypto.usesPreviousKey(value);
  }
}

@Global()
@Module({
  providers: [CredentialsCryptoService],
  exports: [CredentialsCryptoService],
})
export class CredentialsCryptoModule {}
