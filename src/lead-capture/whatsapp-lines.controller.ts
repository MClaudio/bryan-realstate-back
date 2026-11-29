import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { WhatsappProvider } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { toE164 } from './utils/phone';
import { UpdateWhatsappLineDto } from './dto/update-whatsapp-line.dto';
import { EvolutionApiService } from './evolution-api.service';
import { WhatsappLinesService } from './whatsapp-lines.service';

type AuthReq = { user: { userId: string } };

/** Configuración → Integraciones: las 3 líneas de WhatsApp. */
@Controller('whatsapp-lines')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class WhatsappLinesController {
  private readonly logger = new Logger(WhatsappLinesController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lines: WhatsappLinesService,
    private readonly evolution: EvolutionApiService,
  ) {}

  @Get()
  @RequirePermission('configuration', 'access')
  async list() {
    const [lines, statuses] = await Promise.all([
      this.prisma.whatsappLine.findMany({
        orderBy: { code: 'asc' },
        include: { owner: { select: { id: true, firstName: true, lastName: true } } },
      }),
      this.prisma.integrationStatus.findMany(),
    ]);
    return { lines, statuses, evolutionConfigured: this.evolution.configured };
  }

  /** Estado de las líneas de Evolution activas (header). Caché de 20 s por instancia. */
  @Get('connections')
  @RequirePermission('configuration', 'access')
  async connections() {
    if (!this.evolution.configured) return { configured: false, lines: [] };
    const lines = (await this.lines.all()).filter(
      (l) => l.provider === WhatsappProvider.EVOLUTION && l.isActive && l.evolutionInstance,
    );
    const states = await Promise.allSettled(
      lines.map((l) => this.evolution.cachedConnectionState(l.evolutionInstance as string)),
    );
    return {
      configured: true,
      lines: lines.map((l, i) => {
        const result = states[i];
        return {
          id: l.id,
          code: l.code,
          displayName: l.displayName,
          instance: l.evolutionInstance,
          state: result.status === 'fulfilled' ? result.value : 'unknown',
        };
      }),
    };
  }

  /** Estado actual (sin caché) de una línea de Evolution: lo usa el modal del QR mientras espera. */
  @Get(':id/connection')
  @RequirePermission('configuration', 'access')
  async connection(@Param('id', new ParseUUIDPipe()) id: string) {
    const instance = await this.evolutionInstanceOf(id);
    if (!this.evolution.configured) return { configured: false, state: 'unknown' };
    return { configured: true, state: await this.evolution.connectionState(instance) };
  }

  /** Genera el QR para vincular la línea. La instancia sale de la BD, nunca del cliente. */
  @Post(':id/connect')
  @RequirePermission('configuration', 'edit')
  async connect(@Param('id', new ParseUUIDPipe()) id: string) {
    const instance = await this.evolutionInstanceOf(id);
    return this.evolution.connect(instance);
  }

  /** Desvincula el WhatsApp de la línea (logout en Evolution). La instancia y su configuración se conservan. */
  @Post(':id/disconnect')
  @RequirePermission('configuration', 'edit')
  async disconnect(@Req() req: AuthReq, @Param('id', new ParseUUIDPipe()) id: string) {
    const instance = await this.evolutionInstanceOf(id);
    const result = await this.evolution.logout(instance);
    this.logger.log(`Línea Evolution "${instance}" desvinculada por usuario:${req.user.userId}`);
    return result;
  }

  private async evolutionInstanceOf(id: string): Promise<string> {
    const line = await this.prisma.whatsappLine.findUnique({ where: { id } });
    if (!line) throw new NotFoundException('Línea no encontrada');
    if (line.provider !== WhatsappProvider.EVOLUTION || !line.evolutionInstance) {
      throw new BadRequestException('Esta línea no usa Evolution: no se conecta con QR.');
    }
    return line.evolutionInstance;
  }

  @Patch(':id')
  @RequirePermission('configuration', 'edit')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateWhatsappLineDto,
  ) {
    const exists = await this.prisma.whatsappLine.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Línea no encontrada');
    const line = await this.prisma.whatsappLine.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.phoneE164 !== undefined
          ? { phoneE164: dto.phoneE164 ? toE164(dto.phoneE164) ?? dto.phoneE164 : null }
          : {}),
      },
    });
    this.lines.invalidate();
    return line;
  }
}
