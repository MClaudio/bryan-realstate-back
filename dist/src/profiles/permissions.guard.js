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
exports.PermissionsGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const require_permission_decorator_1 = require("./require-permission.decorator");
const profiles_service_1 = require("./profiles.service");
let PermissionsGuard = class PermissionsGuard {
    reflector;
    profilesService;
    constructor(reflector, profilesService) {
        this.reflector = reflector;
        this.profilesService = profilesService;
    }
    async canActivate(context) {
        const required = this.reflector.getAllAndOverride(require_permission_decorator_1.PERMISSION_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!required)
            return true;
        const req = context.switchToHttp().getRequest();
        const userId = req.user?.userId;
        if (!userId)
            throw new common_1.ForbiddenException('No tienes acceso a este recurso');
        if (required.allowSelf && req.params?.id === userId)
            return true;
        const actions = [required.action, ...(required.orActions ?? [])];
        let allowed = false;
        for (const action of actions) {
            if (await this.profilesService.userCan(userId, required.module, action)) {
                allowed = true;
                break;
            }
        }
        if (!allowed)
            throw new common_1.ForbiddenException('No tienes permiso para realizar esta acción');
        return true;
    }
};
exports.PermissionsGuard = PermissionsGuard;
exports.PermissionsGuard = PermissionsGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector,
        profiles_service_1.ProfilesService])
], PermissionsGuard);
//# sourceMappingURL=permissions.guard.js.map