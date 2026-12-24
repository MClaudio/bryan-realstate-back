import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { APPOINTMENT_OUTCOMES, AppointmentsService, type AppointmentOutcome } from './appointments.service';

class ListAppointmentsQuery {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
  /** Id del agente, o "none" para las citas sin asignar. */
  @IsOptional() @Matches(/^(none|[0-9a-f-]{36})$/i) assignedUserId?: string;
}

class CreateAppointmentDto {
  @IsISO8601() startsAt!: string;
  @IsOptional() @IsInt() @Min(10) @Max(600) durationMin?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() clientId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() leadId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() propertyId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() assignedUserId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(1000) notes?: string | null;
  /** Agendar aunque se cruce con otra visita (después de confirmarlo). */
  @IsOptional() @IsBoolean() force?: boolean;
}

class UpdateAppointmentDto {
  @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(1000) notes?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() assignedUserId?: string | null;
  @IsOptional() @IsISO8601() startsAt?: string;
  @IsOptional() @IsInt() @Min(10) @Max(600) durationMin?: number;
  @IsOptional() @IsBoolean() force?: boolean;
}

class AppointmentOutcomeDto {
  @IsIn(APPOINTMENT_OUTCOMES) result!: AppointmentOutcome;
  /** Motivo, solo si el cliente no sigue. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(300) note?: string | null;
}

type AuthedRequest = { user: { userId: string } };

@Controller('appointments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  @RequirePermission('appointments', 'access')
  list(@Query() q: ListAppointmentsQuery) {
    return this.appointments.list(q);
  }

  @Get('search')
  @RequirePermission('appointments', 'access')
  search(@Query('q') q?: string) {
    return this.appointments.searchTargets(String(q ?? '').slice(0, 80));
  }

  @Get(':id')
  @RequirePermission('appointments', 'access')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.appointments.findOne(id);
  }

  @Post()
  @RequirePermission('appointments', 'edit')
  create(@Req() req: AuthedRequest, @Body() dto: CreateAppointmentDto) {
    return this.appointments.create(dto, req.user.userId);
  }

  @Patch(':id')
  @RequirePermission('appointments', 'edit')
  update(@Req() req: AuthedRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateAppointmentDto) {
    return this.appointments.update(id, dto, req.user.userId);
  }

  /** "¿Cómo fue la cita?": marca la cita y mueve su lead en un solo paso. */
  @Post(':id/outcome')
  @RequirePermission('appointments', 'edit')
  resolve(@Req() req: AuthedRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: AppointmentOutcomeDto) {
    return this.appointments.resolve(id, dto.result, dto.note, req.user.userId);
  }

  @Delete(':id')
  @RequirePermission('appointments', 'delete')
  remove(@Req() req: AuthedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.appointments.remove(id, req.user.userId);
  }
}
