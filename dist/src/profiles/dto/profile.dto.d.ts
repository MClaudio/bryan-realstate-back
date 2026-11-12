export declare class CreateProfileDto {
    name: string;
    description?: string;
    permissions: Record<string, Record<string, boolean>>;
}
declare const UpdateProfileDto_base: import("@nestjs/mapped-types").MappedType<Partial<CreateProfileDto>>;
export declare class UpdateProfileDto extends UpdateProfileDto_base {
    isActive?: boolean;
}
export {};
