import { Module } from '@nestjs/common';
import { InboundQueueService } from './inbound-queue.service';
import { IntegrationEventsService } from './integration-events.service';
import { InternalController } from './internal.controller';
import { InternalAuthGuard } from './internal-auth.guard';

@Module({
  controllers: [InternalController],
  providers: [InternalAuthGuard, IntegrationEventsService, InboundQueueService],
  exports: [InternalAuthGuard, IntegrationEventsService, InboundQueueService],
})
export class InternalModule {}
