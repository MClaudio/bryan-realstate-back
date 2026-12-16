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
var WhatsappLinesController_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsappLinesController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const permissions_guard_1 = require("../profiles/permissions.guard");
const require_permission_decorator_1 = require("../profiles/require-permission.decorator");
const prisma_service_1 = require("../prisma/prisma.service");
const phone_1 = require("./utils/phone");
const update_whatsapp_line_dto_1 = require("./dto/update-whatsapp-line.dto");
const evolution_api_service_1 = require("./evolution-api.service");
const whatsapp_lines_service_1 = require("./whatsapp-lines.service");
let WhatsappLinesController = WhatsappLinesController_1 = class WhatsappLinesController {
    prisma;
    lines;
    evolution;
    logger = new common_1.Logger(WhatsappLinesController_1.name);
    constructor(prisma, lines, evolution) {
        this.prisma = prisma;
        this.lines = lines;
        this.evolution = evolution;
    }
    async list() {
        const [lines, statuses] = await Promise.all([
            this.prisma.whatsappLine.findMany({
                orderBy: { code: 'asc' },
                include: { owner: { select: { id: true, firstName: true, lastName: true } } },
            }),
            this.prisma.integrationStatus.findMany(),
        ]);
        return { lines, statuses, evolutionConfigured: this.evolution.configured };
    }
    async connections() {
        if (!this.evolution.configured)
            return { configured: false, lines: [] };
        const lines = (await this.lines.all()).filter((l) => l.provider === client_1.WhatsappProvider.EVOLUTION && l.isActive && l.evolutionInstance);
        const states = await Promise.allSettled(lines.map((l) => this.evolution.cachedConnectionState(l.evolutionInstance)));
        return {
            configured: true,
            lines: lines.map((l, i) => {
                const result = states[i];
                return {
                    id: l.id,
                    code: l.code,
                    displayName: l.displayName,
                    instance: l.evolutionInstance,
                    state: result.status === 'fulfilled' ? result.value : 'unknown',
                };
            }),
        };
    }
    async connection(id) {
        const instance = await this.evolutionInstanceOf(id);
        if (!this.evolution.configured)
            return { configured: false, state: 'unknown' };
        return { configured: true, state: await this.evolution.connectionState(instance) };
    }
    async connect(id) {
        const instance = await this.evolutionInstanceOf(id);
        return this.evolution.connect(instance);
    }
    async disconnect(req, id) {
        const instance = await this.evolutionInstanceOf(id);
        const result = await this.evolution.logout(instance);
        this.logger.log(`Línea Evolution "${instance}" desvinculada por usuario:${req.user.userId}`);
        return result;
    }
    async evolutionInstanceOf(id) {
        const line = await this.prisma.whatsappLine.findUnique({ where: { id } });
        if (!line)
            throw new common_1.NotFoundException('Línea no encontrada');
        if (line.provider !== client_1.WhatsappProvider.EVOLUTION || !line.evolutionInstance) {
            throw new common_1.BadRequestException('Esta línea no usa Evolution: no se conecta con QR.');
        }
        return line.evolutionInstance;
    }
    async update(id, dto) {
        const exists = await this.prisma.whatsappLine.findUnique({ where: { id } });
        if (!exists)
            throw new common_1.NotFoundException('Línea no encontrada');
        const line = await this.prisma.whatsappLine.update({
            where: { id },
            data: {
                ...dto,
                ...(dto.phoneE164 !== undefined
                    ? { phoneE164: dto.phoneE164 ? (0, phone_1.toE164)(dto.phoneE164) ?? dto.phoneE164 : null }
                    : {}),
            },
        });
        this.lines.invalidate();
        return line;
    }
};
exports.WhatsappLinesController = WhatsappLinesController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'access'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], WhatsappLinesController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('connections'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'access'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], WhatsappLinesController.prototype, "connections", null);
__decorate([
    (0, common_1.Get)(':id/connection'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'access'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], WhatsappLinesController.prototype, "connection", null);
__decorate([
    (0, common_1.Post)(':id/connect'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], WhatsappLinesController.prototype, "connect", null);
__decorate([
    (0, common_1.Post)(':id/disconnect'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], WhatsappLinesController.prototype, "disconnect", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_whatsapp_line_dto_1.UpdateWhatsappLineDto]),
    __metadata("design:returntype", Promise)
], WhatsappLinesController.prototype, "update", null);
exports.WhatsappLinesController = WhatsappLinesController = WhatsappLinesController_1 = __decorate([
    (0, common_1.Controller)('whatsapp-lines'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        whatsapp_lines_service_1.WhatsappLinesService,
        evolution_api_service_1.EvolutionApiService])
], WhatsappLinesController);
//# sourceMappingURL=whatsapp-lines.controller.js.map