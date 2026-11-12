import { OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProfileDto, UpdateProfileDto } from './dto/profile.dto';
import { PermissionAction, ProfilePermissions } from './permissions';
export declare class ProfilesService implements OnModuleInit {
    private prisma;
    private readonly logger;
    private cache;
    constructor(prisma: PrismaService);
    onModuleInit(): Promise<void>;
    getModules(): import("./permissions").ModuleDef[];
    getUserProfile(userId: string): Promise<{
        id: string;
        name: string;
        isSystem: boolean;
        isActive: boolean;
        permissions: ProfilePermissions;
    } | null>;
    userCan(userId: string, module: string, action: PermissionAction): Promise<boolean>;
    invalidateCache(): void;
    findAll(): import("@prisma/client").Prisma.PrismaPromise<({
        _count: {
            users: number;
        };
    } & {
        isActive: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        description: string | null;
        isSystem: boolean;
        permissions: import("@prisma/client/runtime/client").JsonValue;
    })[]>;
    findOne(id: string): Promise<{
        _count: {
            users: number;
        };
    } & {
        isActive: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        description: string | null;
        isSystem: boolean;
        permissions: import("@prisma/client/runtime/client").JsonValue;
    }>;
    create(dto: CreateProfileDto): Promise<{
        isActive: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        description: string | null;
        isSystem: boolean;
        permissions: import("@prisma/client/runtime/client").JsonValue;
    }>;
    update(id: string, dto: UpdateProfileDto): Promise<{
        isActive: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        description: string | null;
        isSystem: boolean;
        permissions: import("@prisma/client/runtime/client").JsonValue;
    }>;
    remove(id: string): Promise<{
        id: string;
    }>;
}
