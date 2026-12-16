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
exports.SaleProcessesService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const sale_process_rules_1 = require("./sale-process.rules");
const stageInclude = {
    completedBy: { select: { id: true, firstName: true, lastName: true } },
};
const processInclude = {
    stages: { include: stageInclude },
};
const propertySelect = {
    id: true,
    code: true,
    address: true,
    price: true,
    salePrice: true,
    city: { select: { name: true } },
};
const toNumber = (v) => (v === null ? null : Number(v));
const valuesOf = (row) => ({
    observation: row.observation,
    totalValue: toNumber(row.totalValue),
    depositAmount: toNumber(row.depositAmount),
    registryStatus: row.registryStatus,
    manualCompleted: sale_process_rules_1.MANUAL_STAGES.includes(row.stage) && row.completed,
});
let SaleProcessesService = class SaleProcessesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    serialize(property, process) {
        const applicable = sale_process_rules_1.STAGES_BY_METHOD[process.paymentMethod];
        const byStage = new Map(process.stages.map((s) => [s.stage, s]));
        const stages = sale_process_rules_1.STAGE_ORDER.map((stage) => {
            const row = byStage.get(stage);
            const v = valuesOf(row);
            return {
                stage,
                label: sale_process_rules_1.STAGE_LABELS[stage],
                applies: applicable.includes(stage),
                completed: row.completed,
                completedAt: row.completedAt,
                completedBy: row.completedBy,
                hasData: (0, sale_process_rules_1.stageHasData)(v),
                observation: v.observation,
                totalValue: v.totalValue,
                depositAmount: v.depositAmount,
                balance: v.totalValue !== null ? v.totalValue - (v.depositAmount ?? 0) : null,
                registryStatus: v.registryStatus,
            };
        });
        return {
            propertyId: property.id,
            code: property.code,
            address: property.address,
            cityName: property.city?.name ?? null,
            suggestedTotalValue: Number(property.salePrice ?? property.price),
            paymentMethod: process.paymentMethod,
            progress: (0, sale_process_rules_1.computeProgress)(process.paymentMethod, process.stages),
            stages,
        };
    }
    async getProperty(propertyId) {
        const property = await this.prisma.property.findFirst({
            where: { id: propertyId, deletedAt: null },
            select: propertySelect,
        });
        if (!property)
            throw new common_1.NotFoundException('Propiedad no encontrada');
        return property;
    }
    async ensureProcess(propertyId) {
        const existing = await this.prisma.saleProcess.findUnique({
            where: { propertyId },
            include: processInclude,
        });
        if (!existing) {
            return this.prisma.saleProcess.create({
                data: { propertyId, ...sale_process_rules_1.newSaleProcessCreate },
                include: processInclude,
            });
        }
        if (existing.stages.length === sale_process_rules_1.STAGE_ORDER.length)
            return existing;
        await this.prisma.saleProcessStage.createMany({
            data: sale_process_rules_1.STAGE_ORDER.map((stage) => ({ saleProcessId: existing.id, stage })),
            skipDuplicates: true,
        });
        return this.prisma.saleProcess.findUniqueOrThrow({
            where: { id: existing.id },
            include: processInclude,
        });
    }
    async findAll() {
        const properties = await this.prisma.property.findMany({
            where: { deletedAt: null },
            select: { ...propertySelect, saleProcess: { include: processInclude } },
            orderBy: { createdAt: 'desc' },
        });
        return Promise.all(properties.map(async ({ saleProcess, ...property }) => {
            const process = saleProcess && saleProcess.stages.length === sale_process_rules_1.STAGE_ORDER.length
                ? saleProcess
                : await this.ensureProcess(property.id);
            return this.serialize(property, process);
        }));
    }
    async findOne(propertyId) {
        const property = await this.getProperty(propertyId);
        return this.serialize(property, await this.ensureProcess(propertyId));
    }
    async updatePaymentMethod(propertyId, paymentMethod) {
        const property = await this.getProperty(propertyId);
        const process = await this.ensureProcess(propertyId);
        const updated = await this.prisma.saleProcess.update({
            where: { id: process.id },
            data: { paymentMethod },
            include: processInclude,
        });
        return this.serialize(property, updated);
    }
    async updateStage(propertyId, stage, dto, userId) {
        const sent = Object.keys(dto).filter((k) => dto[k] !== undefined);
        const invalid = sent.filter((k) => !sale_process_rules_1.STAGE_FIELDS[stage].includes(k));
        if (invalid.length) {
            throw new common_1.BadRequestException(`${sale_process_rules_1.STAGE_LABELS[stage]} no acepta: ${invalid.join(', ')}`);
        }
        const property = await this.getProperty(propertyId);
        const process = await this.ensureProcess(propertyId);
        const row = process.stages.find((s) => s.stage === stage);
        const current = valuesOf(row);
        const pick = (incoming, fallback) => incoming === undefined ? fallback : incoming;
        const observation = pick(dto.observation, current.observation);
        const next = {
            observation: observation?.trim() ? observation.trim() : null,
            totalValue: pick(dto.totalValue, current.totalValue),
            depositAmount: pick(dto.depositAmount, current.depositAmount),
            registryStatus: pick(dto.registryStatus, current.registryStatus),
            manualCompleted: pick(dto.completed, current.manualCompleted),
        };
        if (next.totalValue !== null &&
            next.depositAmount !== null &&
            next.depositAmount > next.totalValue) {
            throw new common_1.BadRequestException('La seña no puede ser mayor que el valor total');
        }
        const completed = (0, sale_process_rules_1.isStageComplete)(stage, next);
        const completion = completed
            ? row.completed
                ? {}
                : { completedAt: new Date(), completedById: userId }
            : { completedAt: null, completedById: null };
        await this.prisma.saleProcessStage.update({
            where: { id: row.id },
            data: {
                observation: next.observation,
                totalValue: next.totalValue,
                depositAmount: next.depositAmount,
                registryStatus: next.registryStatus,
                completed,
                ...completion,
            },
        });
        const refreshed = await this.prisma.saleProcess.findUniqueOrThrow({
            where: { id: process.id },
            include: processInclude,
        });
        return this.serialize(property, refreshed);
    }
};
exports.SaleProcessesService = SaleProcessesService;
exports.SaleProcessesService = SaleProcessesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SaleProcessesService);
//# sourceMappingURL=sale-processes.service.js.map