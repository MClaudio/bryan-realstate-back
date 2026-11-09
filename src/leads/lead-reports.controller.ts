import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { IsISO8601, IsOptional } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { LeadReportsService } from './lead-reports.service';

class RangeQuery {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
}

@Controller('lead-reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LeadReportsController {
  constructor(private readonly reports: LeadReportsService) {}

  @Get('summary')
  @RequirePermission('lead_reports', 'access')
  summary(@Query() q: RangeQuery) {
    return this.reports.summary(q.from, q.to);
  }
}
