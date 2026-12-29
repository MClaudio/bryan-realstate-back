import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import {
  LEAD_OUTCOMES,
  LeadOutcomeService,
  type LeadOutcome,
} from './lead-outcome.service';
import { MyWorkService } from './my-work.service';

class LeadOutcomeDto {
  @IsIn(LEAD_OUTCOMES) result!: LeadOutcome;
  /** Motivo si no sigue; nota si sigue en trámite. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(300)
  note?: string | null;
}

type AuthedRequest = { user: { userId: string } };

/** "Te toca a ti": pendientes del asesor en el Dashboard y en Citas. No exige acceso al Dashboard. */
@Controller('my-work')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MyWorkController {
  constructor(
    private readonly myWork: MyWorkService,
    private readonly outcomes: LeadOutcomeService,
  ) {}

  @Get()
  @RequirePermission('leads', 'access', {
    orAny: [['appointments', 'access']],
  })
  overview(@Req() req: AuthedRequest) {
    return this.myWork.overview(req.user.userId);
  }

  /** Quién puede responder por el lead se comprueba en el servicio (su asesor, ADMIN o quien edita Leads). */
  @Post('leads/:id/outcome')
  @RequirePermission('leads', 'access')
  resolveLead(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: LeadOutcomeDto,
  ) {
    return this.outcomes.resolve(id, dto.result, dto.note, req.user.userId);
  }

  /** "Ya le llamé". */
  @Post('leads/:id/called')
  @RequirePermission('leads', 'access')
  called(
    @Req() req: AuthedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.outcomes.called(id, req.user.userId);
  }
}
