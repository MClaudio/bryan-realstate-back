import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateCreditInstitutionDto,
  MAX_ACTIVE_INSTITUTIONS,
  UpdateCreditInstitutionDto,
} from './dto/credit-institution.dto';

/** Configuración → Créditos: instituciones, tasas y condiciones que el agente IA puede decir a un cliente. */
@Controller('credit-institutions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CreditInstitutionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermission('configuration', 'access')
  findAll() {
    return this.prisma.creditInstitution.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  @Post()
  @RequirePermission('configuration', 'edit')
  async create(
    @Req() req: { user: { userId: string } },
    @Body() dto: CreateCreditInstitutionDto,
  ) {
    await this.assertNameFree(dto.name);
    if (dto.isActive !== false) await this.assertRoom();
    return this.prisma.creditInstitution.create({
      data: { ...dto, updatedById: req.user?.userId ?? null },
    });
  }

  @Patch(':id')
  @RequirePermission('configuration', 'edit')
  async update(
    @Req() req: { user: { userId: string } },
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCreditInstitutionDto,
  ) {
    const current = await this.findOrFail(id);
    if (dto.name !== undefined) await this.assertNameFree(dto.name, id);
    if (dto.isActive && !current.isActive) await this.assertRoom();
    return this.prisma.creditInstitution.update({
      where: { id },
      data: { ...dto, updatedById: req.user?.userId ?? null },
    });
  }

  @Delete(':id')
  @RequirePermission('configuration', 'edit')
  async remove(@Param('id', new ParseUUIDPipe()) id: string) {
    await this.findOrFail(id);
    await this.prisma.creditInstitution.delete({ where: { id } });
    return { ok: true };
  }

  private async findOrFail(id: string) {
    const row = await this.prisma.creditInstitution.findUnique({
      where: { id },
    });
    if (!row) throw new NotFoundException('Institución no encontrada');
    return row;
  }

  private async assertNameFree(name: string, exceptId?: string) {
    const taken = await this.prisma.creditInstitution.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (taken) {
      throw new BadRequestException(`Ya existe una institución "${name}"`);
    }
  }

  private async assertRoom() {
    const active = await this.prisma.creditInstitution.count({
      where: { isActive: true },
    });
    if (active >= MAX_ACTIVE_INSTITUTIONS) {
      throw new BadRequestException(
        `Puede haber hasta ${MAX_ACTIVE_INSTITUTIONS} instituciones activas. Desactiva una primero.`,
      );
    }
  }
}
