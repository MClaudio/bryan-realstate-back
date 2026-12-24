import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import aiConfig from './ai.config';
import { ContactAiParserService } from './contact-ai-parser.service';
import { PropertyDescriptionAiService } from './property-description-ai.service';
import { ClientCriteriaAiService } from './client-criteria-ai.service';
import { OpenAiUsageService } from './openai-usage.service';
import { PropertyAlertMessageAiService } from './property-alert-message-ai.service';
import { AiController } from './ai.controller';
import { HandoffNoteAiService } from './handoff-note-ai.service';
import { ReplyAuditorAiService } from './reply-auditor-ai.service';

@Module({
  imports: [ConfigModule.forFeature(aiConfig)],
  controllers: [AiController],
  providers: [
    ContactAiParserService,
    PropertyDescriptionAiService,
    ClientCriteriaAiService,
    OpenAiUsageService,
    PropertyAlertMessageAiService,
    ReplyAuditorAiService,
    HandoffNoteAiService,
  ],
  exports: [
    ContactAiParserService,
    PropertyDescriptionAiService,
    ClientCriteriaAiService,
    PropertyAlertMessageAiService,
    ReplyAuditorAiService,
    HandoffNoteAiService,
  ],
})
export class AiModule {}
