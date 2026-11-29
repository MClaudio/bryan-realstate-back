import { Module } from '@nestjs/common';
import { LeadCaptureModule } from '../lead-capture/lead-capture.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AppointmentAdvisorNoticesService } from './appointment-advisor-notices.service';
import { AppointmentRemindersService } from './appointment-reminders.service';
import { LeadFollowupsService } from './lead-followups.service';

/**
 * Fase 8: recordatorios de visitas (BRE-40) y seguimiento de leads fríos (BRE-43).
 * Siempre por WhatsApp Cloud API (línea EMPRESA) con plantillas aprobadas, vía n8n.
 * Las respuestas a sus botones las procesa OutreachRepliesService (lead-capture).
 * Además, avisos al agente asignado a una cita por la línea ADMIN (Evolution): AppointmentAdvisorNoticesService.
 */
@Module({
  imports: [LeadCaptureModule, NotificationsModule],
  providers: [AppointmentRemindersService, LeadFollowupsService, AppointmentAdvisorNoticesService],
  exports: [AppointmentRemindersService, LeadFollowupsService, AppointmentAdvisorNoticesService],
})
export class OutreachModule {}
