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
var ProfilesService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProfilesService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const permissions_1 = require("./permissions");
const CACHE_TTL_MS = 15_000;
let ProfilesService = ProfilesService_1 = class ProfilesService {
    prisma;
    logger = new common_1.Logger(ProfilesService_1.name);
    cache = new Map();
    constructor(prisma) {
        this.prisma = prisma;
    }
    async onModuleInit() {
        try {
            const full = {};
            for (const mod of permissions_1.MODULES) {
                full[mod.key] = Object.fromEntries(mod.actions.map((a) => [a, true]));
            }
            const admin = await this.prisma.profile.upsert({
                where: { name: 'ADMIN' },
                update: { permissions: full, isSystem: true, isActive: true },
                create: {
                    name: 'ADMIN',
                    description: 'Acceso total al sistema',
                    isSystem: true,
                    permissions: full,
                },
            });
            const others = await this.prisma.profile.findMany({ where: { isSystem: false } });
            for (const profile of others) {
                const clean = (0, permissions_1.sanitizePermissions)(profile.permissions);
                if (JSON.stringify(clean) !== JSON.stringify(profile.permissions)) {
                    await this.prisma.profile.update({ where: { id: profile.id }, data: { permissions: clean } });
                    this.logger.log(`Permisos del perfil "${profile.name}" sincronizados con modules.json`);
                }
            }
            const { count } = await this.prisma.user.updateMany({
                where: { profileId: null },
                data: { profileId: admin.id },
            });
            if (count > 0)
                this.logger.log(`Perfil ADMIN asignado a ${count} usuario(s) sin perfil`);
        }
        catch (error) {
            this.logger.error('No se pudo asegurar el perfil ADMIN', error);
        }
    }
    getModules() {
        return permissions_1.MODULES;
    }
    async getUserProfile(userId) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { profile: { select: { id: true, name: true, isSystem: true, isActive: true, permissions: true } } },
        });
        const profile = user?.profile;
        if (!profile)
            return null;
        return {
            id: profile.id,
            name: profile.name,
            isSystem: profile.isSystem,
            isActive: profile.isActive,
            permissions: profile.isActive ? (0, permissions_1.sanitizePermissions)(profile.permissions) : {},
        };
    }
    async userCan(userId, module, action) {
        const now = Date.now();
        let entry = this.cache.get(userId);
        if (!entry || entry.expiresAt < now) {
            const profile = await this.getUserProfile(userId);
            entry = {
                isSystem: profile?.isSystem ?? false,
                isActive: profile?.isActive ?? false,
                permissions: profile?.permissions ?? {},
                expiresAt: now + CACHE_TTL_MS,
            };
            this.cache.set(userId, entry);
        }
        if (!entry.isActive)
            return false;
        if (entry.isSystem)
            return true;
        const perms = entry.permissions[module];
        return !!perms?.access && perms[action] === true;
    }
    invalidateCache() {
        this.cache.clear();
    }
    findAll() {
        return this.prisma.profile.findMany({
            orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
            include: { _count: { select: { users: true } } },
        });
    }
    async findOne(id) {
        const profile = await this.prisma.profile.findUnique({
            where: { id },
            include: { _count: { select: { users: true } } },
        });
        if (!profile)
            throw new common_1.NotFoundException('Perfil no encontrado');
        return profile;
    }
    async create(dto) {
        const name = dto.name.trim();
        if (await this.prisma.profile.findUnique({ where: { name } })) {
            throw new common_1.ConflictException('Ya existe un perfil con ese nombre');
        }
        return this.prisma.profile.create({
            data: { name, description: dto.description, permissions: (0, permissions_1.sanitizePermissions)(dto.permissions) },
        });
    }
    async update(id, dto) {
        const profile = await this.findOne(id);
        if (profile.isSystem)
            throw new common_1.BadRequestException('Los perfiles de sistema no se pueden editar');
        const data = {};
        if (dto.name !== undefined) {
            const name = dto.name.trim();
            const dup = await this.prisma.profile.findUnique({ where: { name } });
            if (dup && dup.id !== id)
                throw new common_1.ConflictException('Ya existe un perfil con ese nombre');
            data.name = name;
        }
        if (dto.description !== undefined)
            data.description = dto.description;
        if (dto.permissions !== undefined)
            data.permissions = (0, permissions_1.sanitizePermissions)(dto.permissions);
        if (dto.isActive !== undefined) {
            if (dto.isActive === false && profile._count.users > 0) {
                throw new common_1.BadRequestException('No se puede desactivar un perfil con usuarios asignados');
            }
            data.isActive = dto.isActive;
        }
        const updated = await this.prisma.profile.update({ where: { id }, data });
        this.invalidateCache();
        return updated;
    }
    async remove(id) {
        const profile = await this.findOne(id);
        if (profile.isSystem)
            throw new common_1.BadRequestException('Los perfiles de sistema no se pueden eliminar');
        if (profile._count.users > 0) {
            throw new common_1.BadRequestException('No se puede eliminar un perfil con usuarios asignados');
        }
        await this.prisma.profile.delete({ where: { id } });
        this.invalidateCache();
        return { id };
    }
};
exports.ProfilesService = ProfilesService;
exports.ProfilesService = ProfilesService = ProfilesService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ProfilesService);
//# sourceMappingURL=profiles.service.js.map