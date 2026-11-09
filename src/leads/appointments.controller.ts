import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { IsEnum, IsISO8601, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { AppointmentsService } from './appointments.service';

class ListAppointmentsQuery {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
}

class UpdateAppointmentDto {
  @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(1000) notes?: string | null;
}

@Controller('appointments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  @RequirePermission('appointments', 'access')
  list(@Query() q: ListAppointmentsQuery) {
    return this.appointments.list(q);
  }

  @Patch(':id')
  @RequirePermission('appointments', 'edit')
  update(@Req() req: { user: { userId: string } }, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateAppointmentDto) {
    return this.appointments.update(id, dto, req.user.userId);
  }
}
