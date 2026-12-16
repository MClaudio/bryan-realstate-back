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
exports.SaleProcessesController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const permissions_guard_1 = require("../profiles/permissions.guard");
const require_permission_decorator_1 = require("../profiles/require-permission.decorator");
const sale_processes_service_1 = require("./sale-processes.service");
const update_sale_process_dto_1 = require("./dto/update-sale-process.dto");
let SaleProcessesController = class SaleProcessesController {
    saleProcessesService;
    constructor(saleProcessesService) {
        this.saleProcessesService = saleProcessesService;
    }
    findAll() {
        return this.saleProcessesService.findAll();
    }
    findOne(propertyId) {
        return this.saleProcessesService.findOne(propertyId);
    }
    updatePaymentMethod(propertyId, dto) {
        return this.saleProcessesService.updatePaymentMethod(propertyId, dto.paymentMethod);
    }
    updateStage(propertyId, stage, dto, req) {
        return this.saleProcessesService.updateStage(propertyId, stage, dto, req.user.userId);
    }
};
exports.SaleProcessesController = SaleProcessesController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permission_decorator_1.RequirePermission)('processes', 'access'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SaleProcessesController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)(':propertyId'),
    (0, require_permission_decorator_1.RequirePermission)('processes', 'view', { orActions: ['edit'] }),
    __param(0, (0, common_1.Param)('propertyId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SaleProcessesController.prototype, "findOne", null);
__decorate([
    (0, common_1.Patch)(':propertyId'),
    (0, require_permission_decorator_1.RequirePermission)('processes', 'edit'),
    __param(0, (0, common_1.Param)('propertyId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_sale_process_dto_1.UpdatePaymentMethodDto]),
    __metadata("design:returntype", void 0)
], SaleProcessesController.prototype, "updatePaymentMethod", null);
__decorate([
    (0, common_1.Patch)(':propertyId/stages/:stage'),
    (0, require_permission_decorator_1.RequirePermission)('processes', 'edit'),
    __param(0, (0, common_1.Param)('propertyId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('stage', new common_1.ParseEnumPipe(client_1.SaleStage))),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, update_sale_process_dto_1.UpdateSaleStageDto, Object]),
    __metadata("design:returntype", void 0)
], SaleProcessesController.prototype, "updateStage", null);
exports.SaleProcessesController = SaleProcessesController = __decorate([
    (0, common_1.Controller)('sale-processes'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [sale_processes_service_1.SaleProcessesService])
], SaleProcessesController);
//# sourceMappingURL=sale-processes.controller.js.map