import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { GoogleCalendarModule } from '../google-calendar/google-calendar.module';
import { InternalModule } from '../internal/internal.module';
import { AdvisorCalendarService } from './advisor-calendar.service';
import { AdvisorCalendarToolService } from './advisor-calendar-tool.service';
import { AdvisorToolsController } from './advisor-tools.controller';

@Module({
  imports: [ClientsModule, InternalModule, GoogleCalendarModule],
  controllers: [AdvisorToolsController],
  providers: [AdvisorCalendarService, AdvisorCalendarToolService],
})
export class AdvisorModule {}
