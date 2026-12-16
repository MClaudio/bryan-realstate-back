import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationsService } from './notifications.service';
import { WebPushService } from './web-push.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsGateway, WebPushService],
  exports: [NotificationsService, WebPushService],
})
export class NotificationsModule {}
