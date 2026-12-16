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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InternalCredentialsController = exports.IntegrationCredentialsController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../../auth/jwt-auth.guard");
const permissions_guard_1 = require("../../profiles/permissions.guard");
const require_permission_decorator_1 = require("../../profiles/require-permission.decorator");
const internal_auth_guard_1 = require("../../internal/internal-auth.guard");
const integration_credentials_service_1 = require("./integration-credentials.service");
const credentials_dto_1 = require("./dto/credentials.dto");
const parseProvider = (value) => {
    const p = String(value ?? '').toUpperCase();
    if (!credentials_dto_1.PROVIDER_VALUES.includes(p))
        throw new common_1.BadRequestException('Proveedor no válido.');
    return p;
};
const userOf = (req) => req.user?.userId ?? null;
let IntegrationCredentialsController = class IntegrationCredentialsController {
    credentials;
    constructor(credentials) {
        this.credentials = credentials;
    }
    list() {
        return this.credentials.view();
    }
    metaManual(dto, req) {
        return this.credentials.metaManual(dto.userToken, dto.pageId, userOf(req));
    }
    metaPage(dto, req) {
        return this.credentials.selectMetaPage(dto.pageId, userOf(req));
    }
    subscribe(dto, req) {
        return this.credentials.subscribeMetaWebhooks(dto.callbackUrl.trim(), userOf(req));
    }
    whatsappToken(dto, req) {
        return this.credentials.setWhatsAppToken(dto.token, dto.phoneNumberId, userOf(req));
    }
    update(provider, dto, req) {
        return this.credentials.updateSettings(parseProvider(provider), dto, userOf(req));
    }
    connect(provider) {
        return this.credentials.connectUrl(parseProvider(provider));
    }
    callback(provider, dto, req) {
        return this.credentials.handleCallback(parseProvider(provider), dto.code, dto.state, userOf(req));
    }
    test(provider) {
        return this.credentials.test(parseProvider(provider));
    }
    disconnect(provider, req) {
        return this.credentials.disconnect(parseProvider(provider), userOf(req));
    }
};
exports.IntegrationCredentialsController = IntegrationCredentialsController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'access'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('meta/manual'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [credentials_dto_1.MetaManualDto, Object]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "metaManual", null);
__decorate([
    (0, common_1.Post)('meta/page'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [credentials_dto_1.MetaPageDto, Object]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "metaPage", null);
__decorate([
    (0, common_1.Post)('meta/subscribe-webhooks'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [credentials_dto_1.SubscribeWebhooksDto, Object]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "subscribe", null);
__decorate([
    (0, common_1.Post)('whatsapp/token'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [credentials_dto_1.WhatsAppTokenDto, Object]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "whatsappToken", null);
__decorate([
    (0, common_1.Patch)(':provider'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('provider')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, credentials_dto_1.UpdateCredentialSettingsDto, Object]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':provider/connect'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('provider')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "connect", null);
__decorate([
    (0, common_1.Post)(':provider/callback'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('provider')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, credentials_dto_1.OAuthCallbackDto, Object]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "callback", null);
__decorate([
    (0, common_1.Post)(':provider/test'),
    (0, common_1.HttpCode)(200),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('provider')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "test", null);
__decorate([
    (0, common_1.Delete)(':provider'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('provider')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], IntegrationCredentialsController.prototype, "disconnect", null);
exports.IntegrationCredentialsController = IntegrationCredentialsController = __decorate([
    (0, common_1.Controller)('integration-credentials'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [integration_credentials_service_1.IntegrationCredentialsService])
], IntegrationCredentialsController);
let InternalCredentialsController = class InternalCredentialsController {
    credentials;
    constructor(credentials) {
        this.credentials = credentials;
    }
    token(dto) {
        return this.credentials.getAccessToken(dto.provider, { force: dto.force === true });
    }
    webhookVerify(dto) {
        return this.credentials.verifyMetaWebhook(dto.mode ?? '', dto.verifyToken ?? '', dto.challenge ?? '');
    }
    webhookTest(dto) {
        return this.credentials.recordMetaWebhookTest(dto.object, dto.field);
    }
    verifySignature(dto) {
        return this.credentials.verifyMetaWebhookSignature(dto.rawBodyBase64, dto.signature ?? '');
    }
};
exports.InternalCredentialsController = InternalCredentialsController;
__decorate([
    (0, common_1.Post)('credentials/token'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [credentials_dto_1.InternalTokenDto]),
    __metadata("design:returntype", void 0)
], InternalCredentialsController.prototype, "token", null);
__decorate([
    (0, common_1.Post)('meta/webhook-verify'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [credentials_dto_1.MetaWebhookVerifyDto]),
    __metadata("design:returntype", void 0)
], InternalCredentialsController.prototype, "webhookVerify", null);
__decorate([
    (0, common_1.Post)('meta/webhook-test'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [credentials_dto_1.MetaWebhookTestDto]),
    __metadata("design:returntype", void 0)
], InternalCredentialsController.prototype, "webhookTest", null);
__decorate([
    (0, common_1.Post)('meta/verify-signature'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [credentials_dto_1.MetaVerifySignatureDto]),
    __metadata("design:returntype", void 0)
], InternalCredentialsController.prototype, "verifySignature", null);
exports.InternalCredentialsController = InternalCredentialsController = __decorate([
    (0, common_1.Controller)('internal'),
    (0, common_1.UseGuards)(internal_auth_guard_1.InternalAuthGuard),
    __metadata("design:paramtypes", [integration_credentials_service_1.IntegrationCredentialsService])
], InternalCredentialsController);
//# sourceMappingURL=integration-credentials.controller.js.map