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
exports.PropertyChecklistService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const checklist_items_1 = require("./checklist-items");
const checkedBySelect = {
    select: { id: true, firstName: true, lastName: true },
};
let PropertyChecklistService = class PropertyChecklistService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async ensureProperty(propertyId) {
        const property = await this.prisma.property.findFirst({
            where: { id: propertyId, deletedAt: null },
            select: { id: true },
        });
        if (!property)
            throw new common_1.NotFoundException('Propiedad no encontrada');
    }
    async findByProperty(propertyId) {
        await this.ensureProperty(propertyId);
        const rows = await this.prisma.propertyChecklistItem.findMany({
            where: { propertyId },
            include: { checkedBy: checkedBySelect },
        });
        const bySideKey = new Map(rows.map((r) => [`${r.side}:${r.itemKey}`, r]));
        const build = (side) => checklist_items_1.CHECKLIST_ITEMS[side].map((item) => {
            const row = bySideKey.get(`${side}:${item.key}`);
            const checked = row?.checked ?? false;
            return {
                key: item.key,
                label: item.label,
                checked,
                checkedAt: checked ? row.checkedAt : null,
                checkedBy: checked ? row.checkedBy : null,
            };
        });
        return {
            Comprador: build(client_1.ProcessType.Comprador),
            Vendedor: build(client_1.ProcessType.Vendedor),
        };
    }
    async updateItem(propertyId, dto, userId) {
        if (!(0, checklist_items_1.isValidItem)(dto.side, dto.itemKey)) {
            throw new common_1.BadRequestException('Ítem de checklist no válido');
        }
        await this.ensureProperty(propertyId);
        const state = dto.checked
            ? { checked: true, checkedAt: new Date(), checkedById: userId }
            : { checked: false, checkedAt: null, checkedById: null };
        const row = await this.prisma.propertyChecklistItem.upsert({
            where: {
                propertyId_side_itemKey: {
                    propertyId,
                    side: dto.side,
                    itemKey: dto.itemKey,
                },
            },
            create: { propertyId, side: dto.side, itemKey: dto.itemKey, ...state },
            update: state,
            include: { checkedBy: checkedBySelect },
        });
        return {
            side: row.side,
            key: row.itemKey,
            checked: row.checked,
            checkedAt: row.checkedAt,
            checkedBy: row.checkedBy,
        };
    }
};
exports.PropertyChecklistService = PropertyChecklistService;
exports.PropertyChecklistService = PropertyChecklistService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], PropertyChecklistService);
//# sourceMappingURL=property-checklist.service.js.map