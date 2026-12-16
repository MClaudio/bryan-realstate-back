import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { AlertTrigger } from '@prisma/client';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { MAX_ALERT_CHARS } from './alert-message';
import { PropertyAlertsService } from './property-alerts.service';

class SendAlertDto {
  @IsString() @MinLength(20) @MaxLength(MAX_ALERT_CHARS + 50) messageText!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(2000) @IsUUID('4', { each: true }) clientIds!: string[];
}

type AuthReq = { user: { userId: string } };

/** Avisos de nuevas propiedades a clientes interesados (vista de la propiedad). */
@Controller('properties/:id/alerts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PropertyAlertsController {
  constructor(private readonly alerts: PropertyAlertsService) {}

  @Get('preview')
  @RequirePermission('properties', 'notify')
  preview(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.alerts.preview(id);
  }

  @Post('message/regenerate')
  @RequirePermission('properties', 'notify')
  regenerate(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.alerts.regenerate(id);
  }

  @Post('send')
  @RequirePermission('properties', 'notify')
  send(@Req() req: AuthReq, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: SendAlertDto) {
    return this.alerts.send(id, dto, req.user.userId, AlertTrigger.MANUAL);
  }

  /** Historial de envíos (lo ve cualquiera que pueda ver la propiedad). */
  @Get()
  @RequirePermission('properties', 'view')
  list(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.alerts.listBatches(id);
  }

  @Get('batches/:batchId')
  @RequirePermission('properties', 'view')
  detail(@Param('id', new ParseUUIDPipe()) id: string, @Param('batchId', new ParseUUIDPipe()) batchId: string) {
    return this.alerts.batchDetail(id, batchId);
  }

  @Post('batches/:batchId/cancel')
  @RequirePermission('properties', 'notify')
  cancel(@Param('id', new ParseUUIDPipe()) id: string, @Param('batchId', new ParseUUIDPipe()) batchId: string) {
    return this.alerts.cancelBatch(id, batchId);
  }
}
