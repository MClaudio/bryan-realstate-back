import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { toE164 } from './utils/phone';
import { UpdateWhatsappLineDto } from './dto/update-whatsapp-line.dto';
import { WhatsappLinesService } from './whatsapp-lines.service';

/** Configuración → Integraciones: las 3 líneas de WhatsApp. */
@Controller('whatsapp-lines')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class WhatsappLinesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lines: WhatsappLinesService,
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
    return { lines, statuses };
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
