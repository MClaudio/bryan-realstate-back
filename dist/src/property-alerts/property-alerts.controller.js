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
exports.PropertyAlertsController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const permissions_guard_1 = require("../profiles/permissions.guard");
const require_permission_decorator_1 = require("../profiles/require-permission.decorator");
const alert_message_1 = require("./alert-message");
const property_alerts_service_1 = require("./property-alerts.service");
class SendAlertDto {
    messageText;
    clientIds;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(20),
    (0, class_validator_1.MaxLength)(alert_message_1.MAX_ALERT_CHARS + 50),
    __metadata("design:type", String)
], SendAlertDto.prototype, "messageText", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(2000),
    (0, class_validator_1.IsUUID)('4', { each: true }),
    __metadata("design:type", Array)
], SendAlertDto.prototype, "clientIds", void 0);
let PropertyAlertsController = class PropertyAlertsController {
    alerts;
    constructor(alerts) {
        this.alerts = alerts;
    }
    preview(id) {
        return this.alerts.preview(id);
    }
    regenerate(id) {
        return this.alerts.regenerate(id);
    }
    send(req, id, dto) {
        return this.alerts.send(id, dto, req.user.userId, client_1.AlertTrigger.MANUAL);
    }
    list(id) {
        return this.alerts.listBatches(id);
    }
    detail(id, batchId) {
        return this.alerts.batchDetail(id, batchId);
    }
    cancel(id, batchId) {
        return this.alerts.cancelBatch(id, batchId);
    }
};
exports.PropertyAlertsController = PropertyAlertsController;
__decorate([
    (0, common_1.Get)('preview'),
    (0, require_permission_decorator_1.RequirePermission)('properties', 'notify'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], PropertyAlertsController.prototype, "preview", null);
__decorate([
    (0, common_1.Post)('message/regenerate'),
    (0, require_permission_decorator_1.RequirePermission)('properties', 'notify'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], PropertyAlertsController.prototype, "regenerate", null);
__decorate([
    (0, common_1.Post)('send'),
    (0, require_permission_decorator_1.RequirePermission)('properties', 'notify'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, SendAlertDto]),
    __metadata("design:returntype", void 0)
], PropertyAlertsController.prototype, "send", null);
__decorate([
    (0, common_1.Get)(),
    (0, require_permission_decorator_1.RequirePermission)('properties', 'view'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], PropertyAlertsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('batches/:batchId'),
    (0, require_permission_decorator_1.RequirePermission)('properties', 'view'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Param)('batchId', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], PropertyAlertsController.prototype, "detail", null);
__decorate([
    (0, common_1.Post)('batches/:batchId/cancel'),
    (0, require_permission_decorator_1.RequirePermission)('properties', 'notify'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Param)('batchId', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], PropertyAlertsController.prototype, "cancel", null);
exports.PropertyAlertsController = PropertyAlertsController = __decorate([
    (0, common_1.Controller)('properties/:id/alerts'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [property_alerts_service_1.PropertyAlertsService])
], PropertyAlertsController);
//# sourceMappingURL=property-alerts.controller.js.map