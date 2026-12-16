"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IntegrationCredentialsModule = void 0;
const common_1 = require("@nestjs/common");
const internal_module_1 = require("../../internal/internal.module");
const notifications_module_1 = require("../../notifications/notifications.module");
const google_auth_module_1 = require("../../google-auth/google-auth.module");
const integration_credentials_service_1 = require("./integration-credentials.service");
const integration_credentials_controller_1 = require("./integration-credentials.controller");
let IntegrationCredentialsModule = class IntegrationCredentialsModule {
};
exports.IntegrationCredentialsModule = IntegrationCredentialsModule;
exports.IntegrationCredentialsModule = IntegrationCredentialsModule = __decorate([
    (0, common_1.Module)({
        imports: [internal_module_1.InternalModule, notifications_module_1.NotificationsModule, google_auth_module_1.GoogleAuthModule],
        controllers: [integration_credentials_controller_1.IntegrationCredentialsController, integration_credentials_controller_1.InternalCredentialsController],
        providers: [integration_credentials_service_1.IntegrationCredentialsService],
        exports: [integration_credentials_service_1.IntegrationCredentialsService],
    })
], IntegrationCredentialsModule);
//# sourceMappingURL=integration-credentials.module.js.map