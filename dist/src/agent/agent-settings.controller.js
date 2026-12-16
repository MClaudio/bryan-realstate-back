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
exports.AgentSettingsController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const permissions_guard_1 = require("../profiles/permissions.guard");
const require_permission_decorator_1 = require("../profiles/require-permission.decorator");
const prisma_service_1 = require("../prisma/prisma.service");
const agent_settings_dto_1 = require("./dto/agent-settings.dto");
const comment_dm_1 = require("../lead-capture/comment-dm");
const style_examples_1 = require("./style-examples");
let AgentSettingsController = class AgentSettingsController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async settingsRow() {
        const row = await this.prisma.leadCaptureSettings.findFirst();
        return row ?? this.prisma.leadCaptureSettings.create({ data: {} });
    }
    async get() {
        const [settings, faq] = await Promise.all([
            this.settingsRow(),
            this.prisma.companyFaq.findMany({ orderBy: [{ topic: 'asc' }, { sortOrder: 'asc' }] }),
        ]);
        return { settings, faq };
    }
    async update(dto) {
        for (const v of dto.tiktokReplyVariants ?? []) {
            const error = (0, comment_dm_1.validateTiktokReply)(v);
            if (error)
                throw new common_1.BadRequestException(`${error} ("${v.slice(0, 60)}")`);
        }
        const dmError = (0, comment_dm_1.validateDmTemplate)(dto.defaultDmTemplate);
        if (dmError)
            throw new common_1.BadRequestException(dmError);
        const styleExamples = dto.styleExamples ? (0, style_examples_1.normalizeStyleExamples)(dto.styleExamples) : undefined;
        const examplesError = styleExamples ? (0, style_examples_1.validateStyleExamples)(styleExamples) : null;
        if (examplesError)
            throw new common_1.BadRequestException(examplesError);
        const row = await this.settingsRow();
        const { nonWorkingDays, guideMessages, ...rest } = dto;
        delete rest.styleExamples;
        const noData = typeof guideMessages?.no_data === 'string' ? guideMessages.no_data.trim().slice(0, 400) : '';
        return this.prisma.leadCaptureSettings.update({
            where: { id: row.id },
            data: {
                ...rest,
                ...(guideMessages ? { guideMessages: noData ? { no_data: noData } : client_1.Prisma.DbNull } : {}),
                ...(styleExamples ? { styleExamples } : {}),
                ...(nonWorkingDays ? { nonWorkingDays: nonWorkingDays.map((d) => new Date(`${d}T00:00:00Z`)) } : {}),
            },
        });
    }
    createFaq(req, dto) {
        return this.prisma.companyFaq.create({ data: { ...dto, updatedById: req.user?.userId ?? null } });
    }
    async updateFaq(req, id, dto) {
        const exists = await this.prisma.companyFaq.findUnique({ where: { id } });
        if (!exists)
            throw new common_1.NotFoundException('Pregunta no encontrada');
        return this.prisma.companyFaq.update({ where: { id }, data: { ...dto, updatedById: req.user?.userId ?? null } });
    }
    async deleteFaq(id) {
        const exists = await this.prisma.companyFaq.findUnique({ where: { id } });
        if (!exists)
            throw new common_1.NotFoundException('Pregunta no encontrada');
        await this.prisma.companyFaq.delete({ where: { id } });
        return { ok: true };
    }
    audit(all) {
        return this.prisma.aiReplyAudit.findMany({
            where: all === 'true' ? {} : { validation: { in: [client_1.AiReplyValidation.BLOCKED, client_1.AiReplyValidation.CORRECTED] } },
            orderBy: { createdAt: 'desc' },
            take: 100,
        });
    }
};
exports.AgentSettingsController = AgentSettingsController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'access'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AgentSettingsController.prototype, "get", null);
__decorate([
    (0, common_1.Patch)(),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [agent_settings_dto_1.UpdateAgentSettingsDto]),
    __metadata("design:returntype", Promise)
], AgentSettingsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)('faq'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, agent_settings_dto_1.CompanyFaqDto]),
    __metadata("design:returntype", void 0)
], AgentSettingsController.prototype, "createFaq", null);
__decorate([
    (0, common_1.Patch)('faq/:id'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, agent_settings_dto_1.UpdateCompanyFaqDto]),
    __metadata("design:returntype", Promise)
], AgentSettingsController.prototype, "updateFaq", null);
__decorate([
    (0, common_1.Delete)('faq/:id'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AgentSettingsController.prototype, "deleteFaq", null);
__decorate([
    (0, common_1.Get)('audit'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'access'),
    __param(0, (0, common_1.Query)('all')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AgentSettingsController.prototype, "audit", null);
exports.AgentSettingsController = AgentSettingsController = __decorate([
    (0, common_1.Controller)('agent-settings'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AgentSettingsController);
//# sourceMappingURL=agent-settings.controller.js.map