export declare const PERMISSION_ACTIONS: readonly ["access", "create", "edit", "delete", "view", "print", "download", "notify"];
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];
export interface ModuleDef {
    key: string;
    label: string;
    path: string;
    icon: string;
    inMenu: boolean;
    order: number;
    group?: string;
    actions: PermissionAction[];
}
export type ModulePermissions = Partial<Record<PermissionAction, boolean>>;
export type ProfilePermissions = Record<string, ModulePermissions>;
export declare const MODULES: ModuleDef[];
export declare const MODULE_KEYS: string[];
export declare function sanitizePermissions(input: unknown): ProfilePermissions;
