import { Module } from '@nestjs/common';
import { InternalModule } from '../internal/internal.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AlertRepliesService } from './alert-replies.service';
import { CaptureCoreService } from './capture-core.service';
import { ChatwootProcessor } from './chatwoot.processor';
import { CommentProcessor } from './comment.processor';
import { ClientFlowService } from './client-flow.service';
import { ContactGuardService } from './contact-guard.service';
import { EvolutionApiService } from './evolution-api.service';
import { EvolutionProcessor } from './evolution.processor';
import { KeywordMatcherService } from './keyword-matcher.service';
import { LeadCaptureInternalController } from './lead-capture-internal.controller';
import { SharedPostService } from './shared-post.service';
import { OutreachRepliesService } from './outreach-replies.service';
import { WhatsappLinesController } from './whatsapp-lines.controller';
import { WhatsappLinesService } from './whatsapp-lines.service';

/** Captación de leads: líneas de WhatsApp, Evolution, palabras clave y flujo de cliente. */
@Module({
  imports: [InternalModule, NotificationsModule],
  controllers: [LeadCaptureInternalController, WhatsappLinesController],
  providers: [
    WhatsappLinesService,
    EvolutionApiService,
    ContactGuardService,
    CaptureCoreService,
    KeywordMatcherService,
    SharedPostService,
    ClientFlowService,
    EvolutionProcessor,
    ChatwootProcessor,
    AlertRepliesService,
    OutreachRepliesService,
    CommentProcessor,
  ],
  exports: [
    WhatsappLinesService,
    EvolutionApiService,
    ContactGuardService,
    CaptureCoreService,
    KeywordMatcherService,
    ClientFlowService,
    EvolutionProcessor,
  ],
})
export class LeadCaptureModule {}
