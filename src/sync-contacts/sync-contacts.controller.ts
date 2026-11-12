import { Body, Controller, Delete, Get, Post, Query, UseGuards } from '@nestjs/common';
import { SyncContactsService } from './sync-contacts.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { GoogleToDbSyncDto } from './dto/google-to-db-sync.dto';
import { GoogleAuthCodeDto } from './dto/google-auth-code.dto';
import { GooglePreviewResponse } from './sync-contacts.service';

@Controller('sync')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('clients', 'create')
export class SyncContactsController {
  constructor(private readonly syncContactsService: SyncContactsService) {}

  @Get('google-auth-url')
  googleAuthUrl() {
    return this.syncContactsService.getGoogleAuthUrl();
  }

  @Post('google-auth-callback')
  googleAuthCallback(@Body() payload: GoogleAuthCodeDto) {
    return this.syncContactsService.exchangeGoogleAuthCode(payload.code);
  }

  @Post('google-disconnect')
  googleDisconnect() {
    return this.syncContactsService.disconnectGoogle();
  }

  @Get('google-status')
  googleStatus() {
    return this.syncContactsService.getGoogleStatus();
  }

  @Get('google-preview')
  googlePreview(@Query('force') force?: string): Promise<GooglePreviewResponse> {
    return this.syncContactsService.getGooglePreview(force === 'true');
  }

  @Post('google-to-db')
  googleToDb(@Body() payload: GoogleToDbSyncDto) {
    return this.syncContactsService.syncGoogleToDb(payload);
  }

  @Post('db-to-google')
  dbToGoogle() {
    return this.syncContactsService.syncDbToGoogle();
  }

  @Delete('exclusions')
  clearExclusions() {
    return this.syncContactsService.clearExclusions();
  }
}
