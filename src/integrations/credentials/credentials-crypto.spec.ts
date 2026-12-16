import { CredentialsCrypto, isEncrypted, parseEncryptionKey } from './credentials-crypto';

const keyA = Buffer.alloc(32, 1);
const keyB = Buffer.alloc(32, 2);

describe('CredentialsCrypto (AES-256-GCM)', () => {
  it('cifra y descifra; cada cifrado es distinto (IV aleatorio) y no contiene el texto', () => {
    const c = new CredentialsCrypto(keyA);
    const a = c.encrypt('EAAB-token-secreto');
    const b = c.encrypt('EAAB-token-secreto');
    expect(a).not.toBe(b);
    expect(a.startsWith('v1:')).toBe(true);
    expect(a).not.toContain('EAAB');
    expect(c.decrypt(a)).toBe('EAAB-token-secreto');
    expect(isEncrypted(a)).toBe(true);
  });

  it('rechaza un valor alterado o cifrado con otra clave', () => {
    const c = new CredentialsCrypto(keyA);
    const v = c.encrypt('secreto');
    const parts = v.split(':');
    const tampered = [...parts.slice(0, 3), Buffer.from('otra cosa').toString('base64url')].join(':');
    expect(() => c.decrypt(tampered)).toThrow(/descifrar/);
    expect(() => new CredentialsCrypto(keyB).decrypt(v)).toThrow(/descifrar/);
    expect(() => c.decrypt('texto-plano')).toThrow();
  });

  it('rotación: descifra con la clave anterior y avisa que hay que volver a cifrar', () => {
    const old = new CredentialsCrypto(keyA).encrypt('token-viejo');
    const rotated = new CredentialsCrypto(keyB, keyA);
    expect(rotated.decrypt(old)).toBe('token-viejo');
    expect(rotated.usesPreviousKey(old)).toBe(true);
    expect(rotated.usesPreviousKey(rotated.encrypt('nuevo'))).toBe(false);
  });

  it('JSON de secretos', () => {
    const c = new CredentialsCrypto(keyA);
    expect(c.decryptJson(c.encryptJson({ appSecret: 'x' }), {})).toEqual({ appSecret: 'x' });
    expect(c.decryptJson(null, { vacio: true })).toEqual({ vacio: true });
  });

  it('lee la clave en base64, base64url o hex de 32 bytes', () => {
    expect(parseEncryptionKey(keyA.toString('base64'))?.equals(keyA)).toBe(true);
    expect(parseEncryptionKey(keyA.toString('base64url'))?.equals(keyA)).toBe(true);
    expect(parseEncryptionKey(keyA.toString('hex'))?.equals(keyA)).toBe(true);
    expect(parseEncryptionKey('corta')).toBeNull();
    expect(parseEncryptionKey(undefined)).toBeNull();
  });
});
