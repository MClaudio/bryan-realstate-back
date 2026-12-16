import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsString, IsUrl, MaxLength, ValidateNested } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { NotificationsService } from './notifications.service';
import { WebPushService } from './web-push.service';

class PushKeysDto {
  @IsString() @IsNotEmpty() @MaxLength(200) p256dh!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) auth!: string;
}

class PushSubscribeDto {
  @IsUrl({ require_tld: false }) @MaxLength(1000) endpoint!: string;
  @ValidateNested() @Type(() => PushKeysDto) keys!: PushKeysDto;
}

class PushUnsubscribeDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) endpoint!: string;
}

interface AuthenticatedRequest {
  user: {
    userId: string;
  };
}

@Controller('notifications')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('notifications', 'access')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly webPush: WebPushService,
  ) {}

  // ── Notificaciones del navegador (Web Push) ──────────────────────────────────────────
  // Van antes de ':id' para que "push" no se tome como un id.

  @Get('push/public-key')
  pushPublicKey() {
    return { publicKey: this.webPush.enabled ? this.webPush.publicKey : null };
  }

  @Post('push/subscribe')
  pushSubscribe(@Req() req: AuthenticatedRequest, @Body() dto: PushSubscribeDto, @Headers('user-agent') ua?: string) {
    return this.webPush.subscribe(req.user.userId, dto, ua?.slice(0, 300) ?? null);
  }

  @Delete('push/subscribe')
  pushUnsubscribe(@Req() req: AuthenticatedRequest, @Body() dto: PushUnsubscribeDto) {
    return this.webPush.unsubscribe(req.user.userId, dto.endpoint);
  }

  @Get()
  list(
    @Req() req: AuthenticatedRequest,
    @Query('unreadOnly') unreadOnly?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = Number(limit ?? '20');
    const safeLimit = Number.isFinite(parsedLimit)
      ? Math.max(1, Math.min(100, parsedLimit))
      : 20;

    return this.notificationsService.listByUser(
      req.user.userId,
      unreadOnly === 'true',
      safeLimit,
    );
  }

  @Get(':id')
  getOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.notificationsService.getByIdForUser(id, req.user.userId);
  }

  @Patch(':id/read')
  markAsRead(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.notificationsService.markAsRead(id, req.user.userId);
  }
}
