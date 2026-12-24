import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { ConvertLeadDto, ListLeadsQuery, UpdateLeadDto } from './dto/leads.dto';
import { LeadsService } from './leads.service';

type AuthReq = { user: { userId: string } };

/** Módulo "Leads": embudo de captación (comentarios, WhatsApp, Messenger, Instagram, TikTok). */
@Controller('leads')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Get()
  @RequirePermission('leads', 'access')
  list(@Query() q: ListLeadsQuery) {
    return this.leads.list(q);
  }

  /** Pestaña "Con asesor": chats que lleva el equipo, pendientes de contestar y contestados. */
  @Get('human-queue')
  @RequirePermission('leads', 'access')
  humanQueue(@Query() q: ListLeadsQuery) {
    return this.leads.humanQueue(q);
  }

  @Get('export.csv')
  @RequirePermission('leads', 'download')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="leads.csv"')
  export(@Query() q: ListLeadsQuery) {
    return this.leads.exportCsv(q);
  }

  /** Buscador de propiedades para asignar la propiedad de interés a mano (no exige permiso de Propiedades). */
  @Get('property-options')
  @RequirePermission('leads', 'edit')
  propertyOptions(@Query('q') q?: string) {
    return this.leads.propertyOptions(q ?? '');
  }

  @Get(':id')
  @RequirePermission('leads', 'view', { orActions: ['edit'] })
  detail(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.leads.detail(id);
  }

  @Get(':id/messages')
  @RequirePermission('leads', 'view', { orActions: ['edit'] })
  messages(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('conversationId') conversationId?: string,
  ) {
    return this.leads.messages(id, conversationId || undefined);
  }

  @Patch(':id')
  @RequirePermission('leads', 'edit')
  update(
    @Req() req: AuthReq,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leads.update(id, dto, req.user.userId);
  }

  @Post(':id/convert')
  @RequirePermission('leads', 'edit', { orActions: ['create'] })
  convert(
    @Req() req: AuthReq,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ConvertLeadDto,
  ) {
    return this.leads.convert(id, dto, req.user.userId);
  }

  /** Elimina el lead con sus conversaciones y mensajes, aquí y en Chatwoot. Si Chatwoot falla, no se borra nada. */
  @Delete(':id')
  @RequirePermission('leads', 'delete')
  remove(@Req() req: AuthReq, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.leads.remove(id, req.user.userId);
  }
}
