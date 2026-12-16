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
exports.AdvisorToolsController = void 0;
const common_1 = require("@nestjs/common");
const internal_auth_guard_1 = require("../internal/internal-auth.guard");
const clients_service_1 = require("../clients/clients.service");
const prisma_service_1 = require("../prisma/prisma.service");
const advisor_tools_dto_1 = require("./advisor-tools.dto");
const advisor_calendar_service_1 = require("./advisor-calendar.service");
const advisor_calendar_tool_service_1 = require("./advisor-calendar-tool.service");
let AdvisorToolsController = class AdvisorToolsController {
    clients;
    prisma;
    calendar;
    calendarTool;
    constructor(clients, prisma, calendar, calendarTool) {
        this.clients = clients;
        this.prisma = prisma;
        this.calendar = calendar;
        this.calendarTool = calendarTool;
    }
    manageCalendar(dto) {
        return this.calendarTool.run(dto);
    }
    listCalendar(dto) {
        return this.calendar.listDay(dto);
    }
    async registerClient(dto) {
        try {
            const created = await this.clients.create({
                firstName: dto.nombres,
                lastName: dto.apellidos ?? '',
                phone: dto.phone,
                email: dto.email || undefined,
                address: dto.address || undefined,
                ruc: dto.ruc || undefined,
                notes: dto.notes || undefined,
                interestDescription: dto.interest_description || undefined,
                userId: dto.user_id || undefined,
            });
            const fresh = await this.prisma.client.findUnique({
                where: { id: created.id },
                select: { id: true, firstName: true, lastName: true, phone: true, googleContactId: true },
            });
            return {
                ok: true,
                cliente: fresh,
                google: fresh?.googleContactId ? 'sincronizado' : 'pendiente',
            };
        }
        catch (error) {
            if (error instanceof common_1.ConflictException) {
                const body = error.getResponse();
                return { ok: false, motivo: 'telefono_existente', clientId: body.clientId ?? null, mensaje: body.message ?? error.message };
            }
            if (error instanceof common_1.BadRequestException) {
                return { ok: false, motivo: 'datos_invalidos', mensaje: error.message };
            }
            throw error;
        }
    }
};
exports.AdvisorToolsController = AdvisorToolsController;
__decorate([
    (0, common_1.Post)('calendar/manage'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [advisor_tools_dto_1.CalendarToolAdvisorDto]),
    __metadata("design:returntype", void 0)
], AdvisorToolsController.prototype, "manageCalendar", null);
__decorate([
    (0, common_1.Post)('calendar/list'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [advisor_tools_dto_1.ListCalendarAdvisorDto]),
    __metadata("design:returntype", void 0)
], AdvisorToolsController.prototype, "listCalendar", null);
__decorate([
    (0, common_1.Post)('clients/register'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [advisor_tools_dto_1.RegisterClientAdvisorDto]),
    __metadata("design:returntype", Promise)
], AdvisorToolsController.prototype, "registerClient", null);
exports.AdvisorToolsController = AdvisorToolsController = __decorate([
    (0, common_1.Controller)('internal/advisor'),
    (0, common_1.UseGuards)(internal_auth_guard_1.InternalAuthGuard),
    __metadata("design:paramtypes", [clients_service_1.ClientsService,
        prisma_service_1.PrismaService,
        advisor_calendar_service_1.AdvisorCalendarService,
        advisor_calendar_tool_service_1.AdvisorCalendarToolService])
], AdvisorToolsController);
//# sourceMappingURL=advisor-tools.controller.js.map