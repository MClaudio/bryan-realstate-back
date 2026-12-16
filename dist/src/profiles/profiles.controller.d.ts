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
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isActive: boolean;
        description: string | null;
        isSystem: boolean;
        permissions: import("@prisma/client/runtime/client").JsonValue;
    })[]>;
    findOne(id: string): Promise<{
        _count: {
            users: number;
        };
    } & {
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isActive: boolean;
        description: string | null;
        isSystem: boolean;
        permissions: import("@prisma/client/runtime/client").JsonValue;
    }>;
    create(dto: CreateProfileDto): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isActive: boolean;
        description: string | null;
        isSystem: boolean;
        permissions: import("@prisma/client/runtime/client").JsonValue;
    }>;
    update(id: string, dto: UpdateProfileDto): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isActive: boolean;
        description: string | null;
        isSystem: boolean;
        permissions: import("@prisma/client/runtime/client").JsonValue;
    }>;
    remove(id: string): Promise<{
        id: string;
    }>;
}
