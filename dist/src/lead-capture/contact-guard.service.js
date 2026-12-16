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
exports.ContactGuardService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const phone_1 = require("./utils/phone");
const CACHE_MS = 60_000;
let ContactGuardService = class ContactGuardService {
    prisma;
    blacklist = null;
    admins = null;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async isBlacklisted(phone) {
        const tail = (0, phone_1.phoneTail)(phone);
        if (tail.length < 9)
            return false;
        if (!this.blacklist || Date.now() - this.blacklist.at > CACHE_MS) {
            const rows = await this.prisma.blacklist.findMany({ select: { phone: true } });
            this.blacklist = {
                at: Date.now(),
                tails: new Set(rows.map((r) => (0, phone_1.phoneTail)(r.phone)).filter((t) => t.length >= 9)),
            };
        }
        return this.blacklist.tails.has(tail);
    }
    async isActiveAdmin(phone) {
        const tail = (0, phone_1.phoneTail)(phone);
        if (tail.length < 9)
            return false;
        if (!this.admins || Date.now() - this.admins.at > CACHE_MS) {
            const rows = await this.prisma.user.findMany({
                where: { type: client_1.UserType.ADMIN, isActive: true, phone: { not: null } },
                select: { phone: true },
            });
            this.admins = {
                at: Date.now(),
                tails: new Set(rows.map((r) => (0, phone_1.phoneTail)(r.phone)).filter((t) => t.length >= 9)),
            };
        }
        return this.admins.tails.has(tail);
    }
    invalidate() {
        this.blacklist = null;
        this.admins = null;
    }
};
exports.ContactGuardService = ContactGuardService;
exports.ContactGuardService = ContactGuardService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ContactGuardService);
//# sourceMappingURL=contact-guard.service.js.map