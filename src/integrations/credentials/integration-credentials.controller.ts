import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CredentialProvider } from '@prisma/client';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../profiles/permissions.guard';
import { RequirePermission } from '../../profiles/require-permission.decorator';
import { InternalAuthGuard } from '../../internal/internal-auth.guard';
import { IntegrationCredentialsService } from './integration-credentials.service';
import {
  InternalTokenDto,
  MetaManualDto,
  MetaPageDto,
  MetaVerifySignatureDto,
  MetaWebhookTestDto,
  MetaWebhookVerifyDto,
  OAuthCallbackDto,
  PROVIDER_VALUES,
  SubscribeWebhooksDto,
  UpdateCredentialSettingsDto,
  WhatsAppTokenDto,
} from './dto/credentials.dto';

const parseProvider = (value: string): CredentialProvider => {
  const p = String(value ?? '').toUpperCase();
  if (!(PROVIDER_VALUES as readonly string[]).includes(p)) throw new BadRequestException('Proveedor no válido.');
  return p as CredentialProvider;
};

type AuthedRequest = { user?: { userId?: string } };
const userOf = (req: AuthedRequest) => req.user?.userId ?? null;

/**
 * Configuración → Conexiones. Nunca devuelve secretos ni tokens: solo su estado y valores enmascarados.
 */
@Controller('integration-credentials')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class IntegrationCredentialsController {
  constructor(private readonly credentials: IntegrationCredentialsService) {}

  @Get()
  @RequirePermission('configuration', 'access')
  list() {
    return this.credentials.view();
  }

  @Post('meta/manual')
  @RequirePermission('configuration', 'edit')
  metaManual(@Body() dto: MetaManualDto, @Req() req: AuthedRequest) {
    return this.credentials.metaManual(dto.userToken, dto.pageId, userOf(req));
  }

  @Post('meta/page')
  @RequirePermission('configuration', 'edit')
  metaPage(@Body() dto: MetaPageDto, @Req() req: AuthedRequest) {
    return this.credentials.selectMetaPage(dto.pageId, userOf(req));
  }

  @Post('meta/subscribe-webhooks')
  @RequirePermission('configuration', 'edit')
  subscribe(@Body() dto: SubscribeWebhooksDto, @Req() req: AuthedRequest) {
    return this.credentials.subscribeMetaWebhooks(dto.callbackUrl.trim(), userOf(req));
  }

  @Post('whatsapp/token')
  @RequirePermission('configuration', 'edit')
  whatsappToken(@Body() dto: WhatsAppTokenDto, @Req() req: AuthedRequest) {
    return this.credentials.setWhatsAppToken(dto.token, dto.phoneNumberId, userOf(req));
  }

  @Patch(':provider')
  @RequirePermission('configuration', 'edit')
  update(@Param('provider') provider: string, @Body() dto: UpdateCredentialSettingsDto, @Req() req: AuthedRequest) {
    return this.credentials.updateSettings(parseProvider(provider), dto, userOf(req));
  }

  @Post(':provider/connect')
  @RequirePermission('configuration', 'edit')
  connect(@Param('provider') provider: string) {
    return this.credentials.connectUrl(parseProvider(provider));
  }

  @Post(':provider/callback')
  @RequirePermission('configuration', 'edit')
  callback(@Param('provider') provider: string, @Body() dto: OAuthCallbackDto, @Req() req: AuthedRequest) {
    return this.credentials.handleCallback(parseProvider(provider), dto.code, dto.state, userOf(req));
  }

  @Post(':provider/test')
  @HttpCode(200)
  @RequirePermission('configuration', 'edit')
  test(@Param('provider') provider: string) {
    return this.credentials.test(parseProvider(provider));
  }

  @Delete(':provider')
  @RequirePermission('configuration', 'edit')
  disconnect(@Param('provider') provider: string, @Req() req: AuthedRequest) {
    return this.credentials.disconnect(parseProvider(provider), userOf(req));
  }
}

/** Para n8n (firmado por BRE-SIGN): el token vigente y la verificación de los webhooks de Meta. */
@Controller('internal')
@UseGuards(InternalAuthGuard)
export class InternalCredentialsController {
  constructor(private readonly credentials: IntegrationCredentialsService) {}

  @Post('credentials/token')
  @HttpCode(200)
  token(@Body() dto: InternalTokenDto) {
    return this.credentials.getAccessToken(dto.provider as CredentialProvider, { force: dto.force === true });
  }

  @Post('meta/webhook-verify')
  @HttpCode(200)
  webhookVerify(@Body() dto: MetaWebhookVerifyDto) {
    return this.credentials.verifyMetaWebhook(dto.mode ?? '', dto.verifyToken ?? '', dto.challenge ?? '');
  }

  @Post('meta/webhook-test')
  @HttpCode(200)
  webhookTest(@Body() dto: MetaWebhookTestDto) {
    return this.credentials.recordMetaWebhookTest(dto.object, dto.field);
  }

  @Post('meta/verify-signature')
  @HttpCode(200)
  verifySignature(@Body() dto: MetaVerifySignatureDto) {
    return this.credentials.verifyMetaWebhookSignature(dto.rawBodyBase64, dto.signature ?? '');
  }
}
