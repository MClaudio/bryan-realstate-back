import { BadRequestException, Body, ConflictException, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { InternalAuthGuard } from '../internal/internal-auth.guard';
import { ClientsService } from '../clients/clients.service';
import { PrismaService } from '../prisma/prisma.service';
import { CalendarToolAdvisorDto, ListCalendarAdvisorDto, RegisterClientAdvisorDto } from './advisor-tools.dto';
import { AdvisorCalendarService } from './advisor-calendar.service';
import { AdvisorCalendarToolService } from './advisor-calendar-tool.service';

/**
 * Herramientas del asistente del asesor (Polo). Solo firma interna de n8n:
 * el asesor no tiene token de conversación de un lead.
 */
@Controller('internal/advisor')
@UseGuards(InternalAuthGuard)
export class AdvisorToolsController {
  constructor(
    private readonly clients: ClientsService,
    private readonly prisma: PrismaService,
    private readonly calendar: AdvisorCalendarService,
    private readonly calendarTool: AdvisorCalendarToolService,
  ) {}

  /** Herramienta Calendario del asesor (agendar, consultar, listar, eliminar). Devuelve `resultado`. */
  @Post('calendar/manage')
  @HttpCode(200)
  manageCalendar(@Body() dto: CalendarToolAdvisorDto) {
    return this.calendarTool.run(dto);
  }

  /** Eventos del día del asesor (Consultar Calendario). Devuelve `resultado` listo para el agente. */
  @Post('calendar/list')
  @HttpCode(200)
  listCalendar(@Body() dto: ListCalendarAdvisorDto) {
    return this.calendar.listDay(dto);
  }

  /**
   * Crea el cliente con las mismas reglas del admin: teléfono único (409 PHONE_EXISTS)
   * y contacto creado en Google Contacts.
   */
  @Post('clients/register')
  @HttpCode(200)
  async registerClient(@Body() dto: RegisterClientAdvisorDto) {
    // Errores de negocio se devuelven con 200 y `ok: false` para que el flujo de n8n los muestre al asesor.
    try {
      const created = await this.clients.create({
        firstName: dto.nombres,
        lastName: dto.apellidos ?? '',
        phone: dto.phone,
        email: dto.email || undefined,
        address: dto.address || undefined,
        ruc: dto.ruc || undefined,
        notes: dto.notes || undefined,
        interestDescription: dto.interest_description || undefined,
        userId: dto.user_id || undefined,
      } as Parameters<ClientsService['create']>[0]);

      // La sincronización con Google actualiza googleContactId después de crear el cliente.
      const fresh = await this.prisma.client.findUnique({
        where: { id: created.id },
        select: { id: true, firstName: true, lastName: true, phone: true, googleContactId: true },
      });

      return {
        ok: true,
        cliente: fresh,
        google: fresh?.googleContactId ? 'sincronizado' : 'pendiente',
      };
    } catch (error) {
      if (error instanceof ConflictException) {
        const body = error.getResponse() as { clientId?: string; message?: string };
        return { ok: false, motivo: 'telefono_existente', clientId: body.clientId ?? null, mensaje: body.message ?? error.message };
      }
      if (error instanceof BadRequestException) {
        return { ok: false, motivo: 'datos_invalidos', mensaje: error.message };
      }
      throw error;
    }
  }
}
