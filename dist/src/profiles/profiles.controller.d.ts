import { ProfilesService } from './profiles.service';
import { CreateProfileDto, UpdateProfileDto } from './dto/profile.dto';
export declare class ProfilesController {
    private readonly profilesService;
    constructor(profilesService: ProfilesService);
    getModules(): import("./permissions").ModuleDef[];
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
