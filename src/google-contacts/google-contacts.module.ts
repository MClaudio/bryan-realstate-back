import { Module } from '@nestjs/common';
import { GoogleContactsService } from './google-contacts.service';
import { GoogleAuthModule } from '../google-auth/google-auth.module';

@Module({
  imports: [GoogleAuthModule],
  providers: [GoogleContactsService],
  exports: [GoogleContactsService],
})
export class GoogleContactsModule {}
