import { ConfigService } from '@nestjs/config';
export declare class CredentialsCryptoService {
    private readonly crypto;
    constructor(config: ConfigService);
    encrypt(plain: string): string;
    encryptOrNull(plain: string | null | undefined): string | null;
    decrypt(value: string): string;
    open(value: string | null | undefined): string | null;
    encryptJson(value: unknown): string;
    decryptJson<T>(value: string | null | undefined, fallback: T): T;
    needsReencrypt(value: string | null | undefined): boolean;
}
export declare class CredentialsCryptoModule {
}
