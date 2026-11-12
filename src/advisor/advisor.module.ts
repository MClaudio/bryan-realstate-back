import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { InternalModule } from '../internal/internal.module';
import { AdvisorToolsController } from './advisor-tools.controller';

@Module({
  imports: [ClientsModule, InternalModule],
  controllers: [AdvisorToolsController],
})
export class AdvisorModule {}
