import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { ProfilesModule } from './profiles/profiles.module';
import { AuthModule } from './auth/auth.module';
import { ClientsModule } from './clients/clients.module';
import { PropertiesModule } from './properties/properties.module';
import { FilesModule } from './files/files.module';
import { ConfigurationsModule } from './configurations/configurations.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { ProcessesModule } from './processes/processes.module';
import { PropertyInterestsModule } from './property-interests/property-interests.module';
import { PropertyChecklistModule } from './property-checklist/property-checklist.module';
import { SaleProcessesModule } from './sale-processes/sale-processes.module';
import { BlacklistModule } from './blacklist/blacklist.module';
import { GoogleContactsModule } from './google-contacts/google-contacts.module';
import { SyncContactsModule } from './sync-contacts/sync-contacts.module';
import { NotificationsModule } from './notifications/notifications.module';
import { RecommendationsModule } from './recommendations/recommendations.module';
import { validateEnv } from './config/env.validation';
import { RedisModule } from './redis/redis.module';
import { N8nModule } from './integrations/n8n/n8n.module';
import { InternalModule } from './internal/internal.module';
import { LeadCaptureModule } from './lead-capture/lead-capture.module';
import { AgentModule } from './agent/agent.module';
import { SocialPostsModule } from './social-posts/social-posts.module';
import { LeadsModule } from './leads/leads.module';
import { AdvisorModule } from './advisor/advisor.module';
import { PropertyAlertsModule } from './property-alerts/property-alerts.module';
import { OutreachModule } from './outreach/outreach.module';
import { CredentialsCryptoModule } from './integrations/credentials/credentials-crypto.service';
import { IntegrationCredentialsModule } from './integrations/credentials/integration-credentials.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    CredentialsCryptoModule,
    IntegrationCredentialsModule,
    N8nModule,
    InternalModule,
    LeadCaptureModule,
    AgentModule,
    SocialPostsModule,
    LeadsModule,
    AdvisorModule,
    PropertyAlertsModule,
    OutreachModule,
    ProfilesModule,
    UsersModule,
    AuthModule,
    ClientsModule,
    PropertiesModule,
    FilesModule,
    ConfigurationsModule,
    DashboardModule,
    ProcessesModule,
    PropertyInterestsModule,
    PropertyChecklistModule,
    SaleProcessesModule,
    BlacklistModule,
    GoogleContactsModule,
    SyncContactsModule,
    NotificationsModule,
    RecommendationsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
