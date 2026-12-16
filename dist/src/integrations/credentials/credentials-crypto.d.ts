export declare const ENCRYPTED_PREFIX = "v1:";
export declare function parseEncryptionKey(raw: unknown): Buffer | null;
export declare const isEncrypted: (value: string | null | undefined) => boolean;
export declare class CredentialsCrypto {
    private readonly key;
    private readonly previousKey;
    constructor(key: Buffer, previousKey?: Buffer | null);
    encrypt(plain: string): string;
    decrypt(value: string): string;
    usesPreviousKey(value: string): boolean;
    encryptJson(value: unknown): string;
    decryptJson<T>(value: string | null | undefined, fallback: T): T;
    private tryDecrypt;
}
