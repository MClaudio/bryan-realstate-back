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
exports.WhatsappLinesService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const CACHE_MS = 30_000;
let WhatsappLinesService = class WhatsappLinesService {
    prisma;
    cache = null;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async all() {
        if (this.cache && Date.now() - this.cache.at < CACHE_MS)
            return this.cache.lines;
        const lines = await this.prisma.whatsappLine.findMany({ orderBy: { code: 'asc' } });
        this.cache = { at: Date.now(), lines };
        return lines;
    }
    invalidate() {
        this.cache = null;
    }
    async byInstance(instance) {
        const lines = await this.all();
        return lines.find((l) => l.evolutionInstance === instance) ?? null;
    }
    async byCode(code) {
        const lines = await this.all();
        return lines.find((l) => l.code === code) ?? null;
    }
    async byChatwootInbox(inboxId) {
        const lines = await this.all();
        return lines.find((l) => l.chatwootInboxId === inboxId) ?? null;
    }
};
exports.WhatsappLinesService = WhatsappLinesService;
exports.WhatsappLinesService = WhatsappLinesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], WhatsappLinesService);
//# sourceMappingURL=whatsapp-lines.service.js.map