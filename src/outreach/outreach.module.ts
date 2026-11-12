import { Module } from '@nestjs/common';
import { LeadCaptureModule } from '../lead-capture/lead-capture.module';
import { AppointmentRemindersService } from './appointment-reminders.service';
import { LeadFollowupsService } from './lead-followups.service';

/**
 * Fase 8: recordatorios de visitas (BRE-40) y seguimiento de leads fríos (BRE-43).
 * Siempre por WhatsApp Cloud API (línea EMPRESA) con plantillas aprobadas, vía n8n.
 * Las respuestas a sus botones las procesa OutreachRepliesService (lead-capture).
 */
@Module({
  imports: [LeadCaptureModule],
  providers: [AppointmentRemindersService, LeadFollowupsService],
  exports: [AppointmentRemindersService, LeadFollowupsService],
})
export class OutreachModule {}
