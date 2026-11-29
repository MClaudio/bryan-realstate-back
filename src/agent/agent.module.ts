import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { InternalModule } from '../internal/internal.module';
import { LeadCaptureModule } from '../lead-capture/lead-capture.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { AgentDispatchService } from './agent-dispatch.service';
import { AgentToolsController } from './agent-tools.controller';
import { AgentToolsService } from './agent-tools.service';
import { AgentCalendarService } from './agent-calendar.service';
import { AppointmentGoogleSyncService } from './appointment-google-sync.service';
import { GoogleCalendarModule } from '../google-calendar/google-calendar.module';
import { ConversationTokenGuard } from './conversation-token.guard';
import { AgentSettingsController } from './agent-settings.controller';

/** Agente de ventas IA: despacho a n8n, herramientas internas, validador y configuración. */
@Module({
  imports: [InternalModule, LeadCaptureModule, FilesModule, RecommendationsModule, GoogleCalendarModule],
  controllers: [AgentToolsController, AgentSettingsController],
  providers: [AgentToolsService, AgentCalendarService, AppointmentGoogleSyncService, AgentDispatchService, ConversationTokenGuard],
})
export class AgentModule {}
