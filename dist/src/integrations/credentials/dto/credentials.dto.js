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
exports.MetaVerifySignatureDto = exports.MetaWebhookTestDto = exports.MetaWebhookVerifyDto = exports.InternalTokenDto = exports.SubscribeWebhooksDto = exports.WhatsAppTokenDto = exports.MetaPageDto = exports.MetaManualDto = exports.OAuthCallbackDto = exports.UpdateCredentialSettingsDto = exports.PROVIDER_VALUES = void 0;
const class_validator_1 = require("class-validator");
exports.PROVIDER_VALUES = ['META', 'TIKTOK', 'WHATSAPP', 'GOOGLE'];
class UpdateCredentialSettingsDto {
    config;
    secrets;
}
exports.UpdateCredentialSettingsDto = UpdateCredentialSettingsDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], UpdateCredentialSettingsDto.prototype, "config", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], UpdateCredentialSettingsDto.prototype, "secrets", void 0);
class OAuthCallbackDto {
    code;
    state;
}
exports.OAuthCallbackDto = OAuthCallbackDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(4096),
    __metadata("design:type", String)
], OAuthCallbackDto.prototype, "code", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(256),
    __metadata("design:type", String)
], OAuthCallbackDto.prototype, "state", void 0);
class MetaManualDto {
    userToken;
    pageId;
}
exports.MetaManualDto = MetaManualDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(4096),
    __metadata("design:type", String)
], MetaManualDto.prototype, "userToken", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    __metadata("design:type", String)
], MetaManualDto.prototype, "pageId", void 0);
class MetaPageDto {
    pageId;
}
exports.MetaPageDto = MetaPageDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(64),
    __metadata("design:type", String)
], MetaPageDto.prototype, "pageId", void 0);
class WhatsAppTokenDto {
    token;
    phoneNumberId;
}
exports.WhatsAppTokenDto = WhatsAppTokenDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(4096),
    __metadata("design:type", String)
], WhatsAppTokenDto.prototype, "token", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    __metadata("design:type", String)
], WhatsAppTokenDto.prototype, "phoneNumberId", void 0);
class SubscribeWebhooksDto {
    callbackUrl;
}
exports.SubscribeWebhooksDto = SubscribeWebhooksDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], SubscribeWebhooksDto.prototype, "callbackUrl", void 0);
class InternalTokenDto {
    provider;
    force;
}
exports.InternalTokenDto = InternalTokenDto;
__decorate([
    (0, class_validator_1.IsIn)(exports.PROVIDER_VALUES),
    __metadata("design:type", Object)
], InternalTokenDto.prototype, "provider", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], InternalTokenDto.prototype, "force", void 0);
class MetaWebhookVerifyDto {
    mode;
    verifyToken;
    challenge;
}
exports.MetaWebhookVerifyDto = MetaWebhookVerifyDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    __metadata("design:type", String)
], MetaWebhookVerifyDto.prototype, "mode", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(256),
    __metadata("design:type", String)
], MetaWebhookVerifyDto.prototype, "verifyToken", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(256),
    __metadata("design:type", String)
], MetaWebhookVerifyDto.prototype, "challenge", void 0);
class MetaWebhookTestDto {
    object;
    field;
}
exports.MetaWebhookTestDto = MetaWebhookTestDto;
__decorate([
    (0, class_validator_1.IsIn)(['page', 'instagram']),
    __metadata("design:type", String)
], MetaWebhookTestDto.prototype, "object", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(64),
    __metadata("design:type", String)
], MetaWebhookTestDto.prototype, "field", void 0);
class MetaVerifySignatureDto {
    rawBodyBase64;
    signature;
}
exports.MetaVerifySignatureDto = MetaVerifySignatureDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2_000_000),
    __metadata("design:type", String)
], MetaVerifySignatureDto.prototype, "rawBodyBase64", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], MetaVerifySignatureDto.prototype, "signature", void 0);
//# sourceMappingURL=credentials.dto.js.map