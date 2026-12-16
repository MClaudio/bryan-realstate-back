"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CredentialsCrypto = exports.isEncrypted = exports.ENCRYPTED_PREFIX = void 0;
exports.parseEncryptionKey = parseEncryptionKey;
const crypto_1 = require("crypto");
exports.ENCRYPTED_PREFIX = 'v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
function parseEncryptionKey(raw) {
    const value = String(raw ?? '').trim();
    if (!value)
        return null;
    if (/^[0-9a-f]{64}$/i.test(value))
        return Buffer.from(value, 'hex');
    if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(value))
        return null;
    const bytes = Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    return bytes.length === 32 ? bytes : null;
}
const b64u = (buf) => buf.toString('base64url');
const fromB64u = (text) => Buffer.from(text, 'base64url');
const isEncrypted = (value) => typeof value === 'string' && value.startsWith(exports.ENCRYPTED_PREFIX);
exports.isEncrypted = isEncrypted;
class CredentialsCrypto {
    key;
    previousKey;
    constructor(key, previousKey = null) {
        this.key = key;
        this.previousKey = previousKey;
        if (key.length !== 32)
            throw new Error('La clave de cifrado debe tener 32 bytes.');
    }
    encrypt(plain) {
        const iv = (0, crypto_1.randomBytes)(IV_BYTES);
        const cipher = (0, crypto_1.createCipheriv)(ALGORITHM, this.key, iv);
        const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
        const tag = cipher.getAuthTag();
        return `${exports.ENCRYPTED_PREFIX}${b64u(iv)}:${b64u(tag)}:${b64u(data)}`;
    }
    decrypt(value) {
        const result = this.tryDecrypt(value);
        if (result === null) {
            throw new Error('No se pudo descifrar la credencial (clave distinta o valor alterado).');
        }
        return result.plain;
    }
    usesPreviousKey(value) {
        return this.tryDecrypt(value)?.withPrevious ?? false;
    }
    encryptJson(value) {
        return this.encrypt(JSON.stringify(value ?? null));
    }
    decryptJson(value, fallback) {
        if (!value)
            return fallback;
        return JSON.parse(this.decrypt(value));
    }
    tryDecrypt(value) {
        if (!(0, exports.isEncrypted)(value))
            return null;
        const parts = value.slice(exports.ENCRYPTED_PREFIX.length).split(':');
        if (parts.length !== 3)
            return null;
        const [iv, tag, data] = parts.map(fromB64u);
        for (const [key, withPrevious] of [
            [this.key, false],
            [this.previousKey, true],
        ]) {
            if (!key)
                continue;
            try {
                const decipher = (0, crypto_1.createDecipheriv)(ALGORITHM, key, iv);
                decipher.setAuthTag(tag);
                const plain = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
                return { plain, withPrevious };
            }
            catch {
            }
        }
        return null;
    }
}
exports.CredentialsCrypto = CredentialsCrypto;
//# sourceMappingURL=credentials-crypto.js.map