import { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ProfilesService } from './profiles.service';
export declare class PermissionsGuard implements CanActivate {
    private readonly reflector;
    private readonly profilesService;
    constructor(reflector: Reflector, profilesService: ProfilesService);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
