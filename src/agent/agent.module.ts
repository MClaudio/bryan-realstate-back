import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { InternalModule } from '../internal/internal.module';
import { LeadCaptureModule } from '../lead-capture/lead-capture.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { AgentDispatchService } from './agent-dispatch.service';
import { AgentToolsController } from './agent-tools.controller';
import { AgentToolsService } from './agent-tools.service';
import { AgentCallbackService } from './agent-callback.service';
import { AgentMediaService } from './agent-media.service';
import { AgentCalendarService } from './agent-calendar.service';
import { GoogleCalendarModule } from '../google-calendar/google-calendar.module';
import { OutreachModule } from '../outreach/outreach.module';
import { ConversationTokenGuard } from './conversation-token.guard';
import { AgentSettingsController } from './agent-settings.controller';
import { AiModule } from '../ai/ai.module';
import { IncomingImagesService } from './incoming-images.service';
import { ReplyAuditService } from './reply-audit.service';

/** Agente de ventas IA: despacho a n8n, herramientas internas, auditor de respuestas y configuración. */
@Module({
  imports: [
    InternalModule,
    LeadCaptureModule,
    FilesModule,
    RecommendationsModule,
    GoogleCalendarModule,
    OutreachModule,
    AiModule,
  ],
  controllers: [AgentToolsController, AgentSettingsController],
  providers: [
    AgentToolsService,
    AgentMediaService,
    AgentCallbackService,
    AgentCalendarService,
    AgentDispatchService,
    ConversationTokenGuard,
    ReplyAuditService,
    IncomingImagesService,
  ],
})
export class AgentModule {}
