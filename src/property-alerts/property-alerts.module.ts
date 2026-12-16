import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { FilesModule } from '../files/files.module';
import { LeadCaptureModule } from '../lead-capture/lead-capture.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { PropertyAlertsController } from './property-alerts.controller';
import { PropertyAlertsService } from './property-alerts.service';

/** Fase 7: avisos de nuevas propiedades a interesados (solo por WhatsApp Cloud API vía n8n BRE-45). */
@Module({
  imports: [AiModule, FilesModule, LeadCaptureModule, NotificationsModule, RecommendationsModule],
  controllers: [PropertyAlertsController],
  providers: [PropertyAlertsService],
  exports: [PropertyAlertsService],
})
export class PropertyAlertsModule {}
