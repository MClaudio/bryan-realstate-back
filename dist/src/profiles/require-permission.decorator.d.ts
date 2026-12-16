import { PermissionAction } from './permissions';
export declare const PERMISSION_KEY = "required_permission";
export interface RequiredPermission {
    module: string;
    action: PermissionAction;
    allowSelf?: boolean;
    orActions?: PermissionAction[];
}
export declare const RequirePermission: (module: string, action: PermissionAction, options?: {
    allowSelf?: boolean;
    orActions?: PermissionAction[];
}) => import("@nestjs/common").CustomDecorator<string>;
