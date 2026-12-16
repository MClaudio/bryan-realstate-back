import { Module } from '@nestjs/common';
import { InternalModule } from '../../internal/internal.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { GoogleAuthModule } from '../../google-auth/google-auth.module';
import { IntegrationCredentialsService } from './integration-credentials.service';
import { IntegrationCredentialsController, InternalCredentialsController } from './integration-credentials.controller';

@Module({
  imports: [InternalModule, NotificationsModule, GoogleAuthModule],
  controllers: [IntegrationCredentialsController, InternalCredentialsController],
  providers: [IntegrationCredentialsService],
  exports: [IntegrationCredentialsService],
})
export class IntegrationCredentialsModule {}
