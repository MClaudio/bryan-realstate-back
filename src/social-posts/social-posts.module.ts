import { Module } from '@nestjs/common';
import { LeadCaptureModule } from '../lead-capture/lead-capture.module';
import { SocialPostsController } from './social-posts.controller';
import { SocialPostsService } from './social-posts.service';

@Module({
  imports: [LeadCaptureModule],
  controllers: [SocialPostsController],
  providers: [SocialPostsService],
  exports: [SocialPostsService],
})
export class SocialPostsModule {}
