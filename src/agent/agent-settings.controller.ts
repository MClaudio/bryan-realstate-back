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
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AiReplyValidation, Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CompanyFaqDto, UpdateAgentSettingsDto, UpdateCompanyFaqDto } from './dto/agent-settings.dto';
import { validateDmTemplate, validateTiktokReply } from '../lead-capture/comment-dm';
import { normalizeStyleExamples, validateStyleExamples } from './style-examples';

/** Configuración → Agente IA: ajustes, información de la empresa (FAQ) y auditoría de respuestas. */
@Controller('agent-settings')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AgentSettingsController {
  constructor(private readonly prisma: PrismaService) {}

  private async settingsRow() {
    const row = await this.prisma.leadCaptureSettings.findFirst();
    return row ?? this.prisma.leadCaptureSettings.create({ data: {} });
  }

  @Get()
  @RequirePermission('configuration', 'access')
  async get() {
    const [settings, faq] = await Promise.all([
      this.settingsRow(),
      this.prisma.companyFaq.findMany({ orderBy: [{ topic: 'asc' }, { sortOrder: 'asc' }] }),
    ]);
    return { settings, faq };
  }

  @Patch()
  @RequirePermission('configuration', 'edit')
  async update(@Body() dto: UpdateAgentSettingsDto) {
    for (const v of dto.tiktokReplyVariants ?? []) {
      const error = validateTiktokReply(v);
      if (error) throw new BadRequestException(`${error} ("${v.slice(0, 60)}")`);
    }
    const dmError = validateDmTemplate(dto.defaultDmTemplate);
    if (dmError) throw new BadRequestException(dmError);
    const styleExamples = dto.styleExamples ? normalizeStyleExamples(dto.styleExamples) : undefined;
    const examplesError = styleExamples ? validateStyleExamples(styleExamples) : null;
    if (examplesError) throw new BadRequestException(examplesError);
    const row = await this.settingsRow();
    const { nonWorkingDays, guideMessages, ...rest } = dto;
    delete rest.styleExamples;
    // De los mensajes guía solo existe el de respaldo (no_data).
    const noData = typeof guideMessages?.no_data === 'string' ? guideMessages.no_data.trim().slice(0, 400) : '';
    return this.prisma.leadCaptureSettings.update({
      where: { id: row.id },
      data: {
        ...(rest as Prisma.LeadCaptureSettingsUpdateInput),
        ...(guideMessages ? { guideMessages: noData ? { no_data: noData } : Prisma.DbNull } : {}),
        ...(styleExamples ? { styleExamples } : {}),
        ...(nonWorkingDays ? { nonWorkingDays: nonWorkingDays.map((d) => new Date(`${d}T00:00:00Z`)) } : {}),
      },
    });
  }

  @Post('faq')
  @RequirePermission('configuration', 'edit')
  createFaq(@Req() req: { user: { userId: string } }, @Body() dto: CompanyFaqDto) {
    return this.prisma.companyFaq.create({ data: { ...dto, updatedById: req.user?.userId ?? null } });
  }

  @Patch('faq/:id')
  @RequirePermission('configuration', 'edit')
  async updateFaq(
    @Req() req: { user: { userId: string } },
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCompanyFaqDto,
  ) {
    const exists = await this.prisma.companyFaq.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Pregunta no encontrada');
    return this.prisma.companyFaq.update({ where: { id }, data: { ...dto, updatedById: req.user?.userId ?? null } });
  }

  @Delete('faq/:id')
  @RequirePermission('configuration', 'edit')
  async deleteFaq(@Param('id', new ParseUUIDPipe()) id: string) {
    const exists = await this.prisma.companyFaq.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Pregunta no encontrada');
    await this.prisma.companyFaq.delete({ where: { id } });
    return { ok: true };
  }

  /** Últimas respuestas del agente; por defecto solo las bloqueadas o corregidas. */
  @Get('audit')
  @RequirePermission('configuration', 'access')
  audit(@Query('all') all?: string) {
    return this.prisma.aiReplyAudit.findMany({
      where: all === 'true' ? {} : { validation: { in: [AiReplyValidation.BLOCKED, AiReplyValidation.CORRECTED] } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
