"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CredentialsCryptoModule = exports.CredentialsCryptoService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const credentials_crypto_1 = require("./credentials-crypto");
let CredentialsCryptoService = class CredentialsCryptoService {
    crypto;
    constructor(config) {
        const key = (0, credentials_crypto_1.parseEncryptionKey)(config.get('CREDENTIALS_ENCRYPTION_KEY'));
        if (!key)
            throw new Error('CREDENTIALS_ENCRYPTION_KEY falta o no es válida (32 bytes en base64).');
        this.crypto = new credentials_crypto_1.CredentialsCrypto(key, (0, credentials_crypto_1.parseEncryptionKey)(config.get('CREDENTIALS_ENCRYPTION_KEY_OLD')));
    }
    encrypt(plain) {
        return this.crypto.encrypt(plain);
    }
    encryptOrNull(plain) {
        return plain ? this.crypto.encrypt(plain) : null;
    }
    decrypt(value) {
        return this.crypto.decrypt(value);
    }
    open(value) {
        if (!value)
            return null;
        return (0, credentials_crypto_1.isEncrypted)(value) ? this.crypto.decrypt(value) : value;
    }
    encryptJson(value) {
        return this.crypto.encryptJson(value);
    }
    decryptJson(value, fallback) {
        return this.crypto.decryptJson(value, fallback);
    }
    needsReencrypt(value) {
        if (!value)
            return false;
        return !(0, credentials_crypto_1.isEncrypted)(value) || this.crypto.usesPreviousKey(value);
    }
};
exports.CredentialsCryptoService = CredentialsCryptoService;
exports.CredentialsCryptoService = CredentialsCryptoService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], CredentialsCryptoService);
let CredentialsCryptoModule = class CredentialsCryptoModule {
};
exports.CredentialsCryptoModule = CredentialsCryptoModule;
exports.CredentialsCryptoModule = CredentialsCryptoModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        providers: [CredentialsCryptoService],
        exports: [CredentialsCryptoService],
    })
], CredentialsCryptoModule);
//# sourceMappingURL=credentials-crypto.service.js.map