import { Body, Controller, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { SaveBalanceDto } from './dto/save-balance.dto';
import { OpenAiUsageService } from './openai-usage.service';

/** Información financiera de OpenAI: solo perfiles con acceso a Configuración. */
@Controller('ai')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AiController {
  constructor(private readonly usageService: OpenAiUsageService) {}

  @Get('usage')
  @RequirePermission('configuration', 'access')
  usage(@Query('refresh') refresh?: string) {
    return refresh ? this.usageService.refresh() : this.usageService.getSummary();
  }

  @Put('balance')
  @RequirePermission('configuration', 'edit')
  saveBalance(@Req() req: { user: { userId: string } }, @Body() dto: SaveBalanceDto) {
    return this.usageService.saveBalance(dto.balanceUsd, req.user?.userId ?? null);
  }
}
