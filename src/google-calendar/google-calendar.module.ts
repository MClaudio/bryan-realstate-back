import { Module } from '@nestjs/common';
import { GoogleAuthModule } from '../google-auth/google-auth.module';
import { GoogleCalendarService } from './google-calendar.service';
import { AppointmentGoogleSyncService } from './appointment-google-sync.service';

@Module({
  imports: [GoogleAuthModule],
  providers: [GoogleCalendarService, AppointmentGoogleSyncService],
  exports: [GoogleCalendarService, AppointmentGoogleSyncService],
})
export class GoogleCalendarModule {}
