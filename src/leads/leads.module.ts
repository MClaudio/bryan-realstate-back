import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LeadCaptureModule } from '../lead-capture/lead-capture.module';
import { InternalModule } from '../internal/internal.module';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { LeadOutcomeService } from './lead-outcome.service';
import { LeadAttentionAlertsService } from './lead-attention-alerts.service';
import { MyWorkController } from './my-work.controller';
import { MyWorkService } from './my-work.service';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { LeadReportsController } from './lead-reports.controller';
import { LeadReportsService } from './lead-reports.service';
import { IntegrationsController } from './integrations.controller';
import { GoogleCalendarModule } from '../google-calendar/google-calendar.module';
import { OutreachModule } from '../outreach/outreach.module';

/** Gestión de captación: Leads, Citas, Reportes e Integraciones. */
@Module({
  imports: [ClientsModule, NotificationsModule, LeadCaptureModule, InternalModule, GoogleCalendarModule, OutreachModule],
  controllers: [LeadsController, AppointmentsController, LeadReportsController, IntegrationsController, MyWorkController],
  providers: [LeadsService, AppointmentsService, LeadReportsService, LeadOutcomeService, LeadAttentionAlertsService, MyWorkService],
})
export class LeadsModule {}
