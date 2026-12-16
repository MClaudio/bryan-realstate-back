import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { google } from 'googleapis';
import { CredentialProvider } from '@prisma/client';
import { CredentialsCryptoService } from '../integrations/credentials/credentials-crypto.service';

/** Scopes que la app necesita para funcionar. Sin ellos la sesión se considera incompleta. */
export const REQUIRED_GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

const EMAIL_SCOPE = 'https://www.googleapis.com/auth/userinfo.email';

export type GoogleConnectionState =
  | 'disconnected'
  | 'needs_reauth'
  | 'missing_scopes'
  | 'connected';

type OAuth2Client = InstanceType<typeof google.auth.OAuth2>;

/**
 * Única fuente de credenciales de Google para la app (Contacts/People y Calendar).
 * Hay una sola sesión global: un registro en `google_auth_tokens` (provider 'google')
 * con un único consentimiento que cubre todos los scopes requeridos.
 */
@Injectable()
export class GoogleAuthService implements OnModuleInit {
  private readonly logger = new Logger(GoogleAuthService.name);
  /** Client ID/Secret configurados en la plataforma (Configuración → Conexiones). Si no hay, se usa el .env. */
  private clientConfig: { clientId?: string; clientSecret?: string; redirectUri?: string } = {};

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly crypto: CredentialsCryptoService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.reloadClientConfig().catch((error: unknown) =>
      this.logger.warn(`No se pudo leer la configuración de Google guardada: ${(error as Error).message}`),
    );
    await this.encryptStoredTokens().catch((error: unknown) =>
      this.logger.error('No se pudieron cifrar los tokens de Google guardados', error as Error),
    );
  }

  /** Relee el Client ID/Secret guardados (lo llama el servicio de credenciales al guardarlos). */
  async reloadClientConfig(): Promise<void> {
    const row = await this.prisma.integrationCredential.findUnique({ where: { provider: CredentialProvider.GOOGLE } });
    const config = (row?.config ?? {}) as { clientId?: string; redirectUri?: string };
    const secrets = this.crypto.decryptJson<{ clientSecret?: string }>(row?.secrets, {});
    this.clientConfig = { clientId: config.clientId, clientSecret: secrets.clientSecret, redirectUri: config.redirectUri };
  }

  /** Cifra los tokens guardados en texto plano (de antes del cifrado) o con la clave anterior. */
  private async encryptStoredTokens(): Promise<void> {
    const token = await this.prisma.googleAuthToken.findUnique({ where: { provider: 'google' } });
    if (!token) return;
    if (!this.crypto.needsReencrypt(token.accessToken) && !this.crypto.needsReencrypt(token.refreshToken)) return;
    await this.prisma.googleAuthToken.update({
      where: { provider: 'google' },
      data: {
        accessToken: this.crypto.encrypt(this.crypto.open(token.accessToken) ?? ''),
        refreshToken: this.crypto.encryptOrNull(this.crypto.open(token.refreshToken)),
      },
    });
    this.logger.log('Tokens de Google cifrados en la base de datos.');
  }

  getAuthorizationUrl(): string {
    const client = this.createOAuthClient();
    const scopes = this.getConfiguredScopes();

    return client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: scopes,
      include_granted_scopes: true,
    });
  }

  /** Intercambia el código, guarda la sesión y registra el correo de la cuenta conectada. */
  async exchangeCodeForTokens(code: string) {
    const client = this.createOAuthClient();
    const { tokens } = await client.getToken(code);

    if (!tokens.access_token) {
      throw new BadRequestException('No se pudo obtener access_token de Google');
    }

    client.setCredentials(tokens);
    const accountEmail = await this.fetchAccountEmail(client);

    await this.persistTokens(tokens, accountEmail);

    return {
      hasRefreshToken: Boolean(tokens.refresh_token),
      expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null,
      accountEmail,
    };
  }

  async getTokenStatus() {
    const token = await this.prisma.googleAuthToken.findUnique({
      where: { provider: 'google' },
    });

    if (!token) {
      return {
        state: 'disconnected' as GoogleConnectionState,
        connected: false,
        needsReauth: false,
        accountEmail: null,
        scopes: [] as string[],
        missingScopes: [...REQUIRED_GOOGLE_SCOPES],
        hasRefreshToken: false,
        expiresAt: null,
        lastRefreshAt: null,
        lastError: null,
      };
    }

    const scopes = (token.scope ?? '').split(/\s+/).filter(Boolean);
    const missingScopes = REQUIRED_GOOGLE_SCOPES.filter((scope) => !scopes.includes(scope));

    let state: GoogleConnectionState = 'connected';
    if (token.needsReauth) state = 'needs_reauth';
    else if (missingScopes.length > 0) state = 'missing_scopes';

    return {
      state,
      connected: state === 'connected',
      needsReauth: token.needsReauth,
      accountEmail: token.accountEmail ?? null,
      scopes,
      missingScopes,
      hasRefreshToken: Boolean(token.refreshToken),
      expiresAt: token.expiryDate ? token.expiryDate.toISOString() : null,
      lastRefreshAt: token.lastRefreshAt ? token.lastRefreshAt.toISOString() : null,
      lastError: token.lastError,
    };
  }

  /**
   * Cierra la sesión de Google: revoca el token en Google y borra el registro.
   * Los vínculos ya guardados (googleContactId / googleEventId) se conservan.
   */
  async disconnect(): Promise<{ disconnected: true; revoked: boolean }> {
    const token = await this.prisma.googleAuthToken.findUnique({
      where: { provider: 'google' },
    });

    let revoked = false;
    if (token) {
      try {
        const client = this.createOAuthClient();
        await client.revokeToken(this.crypto.open(token.refreshToken) ?? this.crypto.open(token.accessToken) ?? '');
        revoked = true;
      } catch (error) {
        // Si ya estaba revocado en Google, igual cerramos la sesión local.
        this.logger.warn(`No se pudo revocar el token en Google: ${(error as Error).message}`);
      }
    }

    await this.prisma.googleAuthToken.deleteMany({ where: { provider: 'google' } });
    return { disconnected: true, revoked };
  }

  /** Devuelve un cliente OAuth listo para usar con las APIs de Google (People, Calendar). */
  async getAuthorizedClient(): Promise<OAuth2Client> {
    const oauthClient = this.createOAuthClient();
    const token = await this.prisma.googleAuthToken.findUnique({
      where: { provider: 'google' },
    });

    if (!token) {
      throw new BadRequestException('Google no está conectado. Autoriza la aplicación primero.');
    }

    if (token.needsReauth) {
      throw new BadRequestException(
        'La autorización de Google expiró o fue revocada. Vuelve a iniciar sesión con Google.',
      );
    }

    const missing = REQUIRED_GOOGLE_SCOPES.filter(
      (scope) => !(token.scope ?? '').split(/\s+/).includes(scope),
    );
    if (missing.length > 0) {
      throw new BadRequestException(
        'La sesión de Google no tiene todos los permisos necesarios. Reconecta Google.',
      );
    }

    oauthClient.setCredentials({
      access_token: this.crypto.open(token.accessToken) ?? undefined,
      refresh_token: this.crypto.open(token.refreshToken) ?? undefined,
      expiry_date: token.expiryDate ? token.expiryDate.getTime() : undefined,
      token_type: token.tokenType ?? undefined,
      scope: token.scope ?? undefined,
    });

    oauthClient.on('tokens', (tokens) => {
      void this.persistTokens(tokens).catch((error: unknown) => {
        this.logger.error('No se pudieron persistir tokens renovados de Google', error as Error);
      });
    });

    const REFRESH_MARGIN_MS = 5 * 60_000;
    const isExpired = token.expiryDate
      ? token.expiryDate.getTime() <= Date.now() + REFRESH_MARGIN_MS
      : true;

    if (isExpired && token.refreshToken) {
      try {
        const accessTokenResponse = await oauthClient.getAccessToken();
        if (!accessTokenResponse.token) {
          throw new BadRequestException('Google no devolvió un access_token al renovar');
        }
      } catch (error) {
        if (await this.handleInvalidGrantError(error)) {
          throw new BadRequestException(
            'La autorización de Google expiró o fue revocada. Vuelve a iniciar sesión con Google.',
          );
        }
        throw error;
      }
    }

    return oauthClient;
  }

  /** Fuerza una obtención/renovación de access token para mantener vivo el refresh_token. */
  async ensureFreshToken(): Promise<{ expiresAt: string | null }> {
    const oauthClient = await this.getAuthorizedClient();
    const expiryDate = oauthClient.credentials.expiry_date;
    return { expiresAt: expiryDate ? new Date(expiryDate).toISOString() : null };
  }

  /**
   * Ejecuta una llamada a la API de Google con reintentos para 429/5xx
   * y marca la sesión como `needsReauth` si Google devuelve invalid_grant.
   */
  async withRetry<T>(callback: () => Promise<T>, maxAttempts = 3): Promise<T> {
    let currentError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await callback();
      } catch (error) {
        currentError = error;

        if (await this.handleInvalidGrantError(error)) {
          throw new BadRequestException(
            'La autorización de Google expiró o fue revocada. Vuelve a iniciar sesión con Google.',
          );
        }

        const status =
          (error as { code?: number })?.code ??
          (error as { response?: { status?: number } })?.response?.status;

        const shouldRetry = status === 429 || status === 500 || status === 502 || status === 503;
        if (!shouldRetry || attempt === maxAttempts) {
          throw error;
        }

        const backoffMs = 250 * 2 ** (attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    }

    throw currentError;
  }

  createOAuthClient(): OAuth2Client {
    const clientId = this.clientConfig.clientId || this.configService.get<string>('GOOGLE_CLIENT_ID');
    const clientSecret = this.clientConfig.clientSecret || this.configService.get<string>('GOOGLE_CLIENT_SECRET');
    const redirectUri = this.clientConfig.redirectUri || this.configService.get<string>('GOOGLE_REDIRECT_URI');

    if (!clientId || !clientSecret || !redirectUri) {
      throw new BadRequestException(
        'Falta configurar Google (Client ID, Client Secret y URL de retorno) en Configuración → Conexiones o en el .env',
      );
    }

    return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  }

  /** Scopes configurados, más el de email (para saber qué cuenta quedó conectada). */
  private getConfiguredScopes(): string[] {
    const configured =
      this.configService.get<string>('GOOGLE_SCOPE') ?? REQUIRED_GOOGLE_SCOPES.join(' ');
    const scopes = configured
      .split(/[\s,]+/)
      .map((scope) => scope.trim())
      .filter(Boolean);

    for (const required of REQUIRED_GOOGLE_SCOPES) {
      if (!scopes.includes(required)) scopes.push(required);
    }
    if (!scopes.includes(EMAIL_SCOPE)) scopes.push(EMAIL_SCOPE);
    return scopes;
  }

  private async fetchAccountEmail(client: OAuth2Client): Promise<string | null> {
    try {
      const oauth2 = google.oauth2({ version: 'v2', auth: client });
      const { data } = await oauth2.userinfo.get();
      return data.email ?? null;
    } catch (error) {
      this.logger.warn(`No se pudo leer el correo de la cuenta de Google: ${(error as Error).message}`);
      return null;
    }
  }

  private async persistTokens(
    tokens: OAuth2Client['credentials'],
    accountEmail?: string | null,
  ) {
    const existing = await this.prisma.googleAuthToken.findUnique({
      where: { provider: 'google' },
    });

    // Se guarda cifrado; si Google no manda uno nuevo se conserva el guardado (ya cifrado).
    const accessToken = tokens.access_token ? this.crypto.encrypt(tokens.access_token) : existing?.accessToken;
    const refreshToken = tokens.refresh_token ? this.crypto.encrypt(tokens.refresh_token) : existing?.refreshToken ?? null;
    if (!accessToken) {
      throw new BadRequestException('No se pudo persistir token de Google sin access_token');
    }

    const emailToStore = accountEmail !== undefined ? accountEmail : existing?.accountEmail ?? null;

    await this.prisma.googleAuthToken.upsert({
      where: { provider: 'google' },
      create: {
        provider: 'google',
        accessToken,
        refreshToken,
        tokenType: tokens.token_type ?? null,
        scope: tokens.scope ?? null,
        expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
        accountEmail: emailToStore,
        needsReauth: false,
        lastError: null,
        lastRefreshAt: new Date(),
      },
      update: {
        accessToken,
        refreshToken,
        tokenType: tokens.token_type ?? existing?.tokenType ?? null,
        scope: tokens.scope ?? existing?.scope ?? null,
        expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : existing?.expiryDate ?? null,
        accountEmail: emailToStore,
        needsReauth: false,
        lastError: null,
        lastRefreshAt: new Date(),
      },
    });
  }

  private async handleInvalidGrantError(error: unknown): Promise<boolean> {
    // OAuth devuelve data.error como texto ("invalid_grant"); las APIs (Calendar, People) lo devuelven como
    // objeto { code, message, status }. Se aceptan los dos para no esconder el error real.
    const gaxiosError = error as {
      message?: unknown;
      response?: { data?: { error?: unknown; error_description?: unknown } };
    };
    const text = (v: unknown): string =>
      typeof v === 'string' ? v : v && typeof v === 'object' && 'status' in v ? String((v as { status: unknown }).status) : '';

    const message = text(gaxiosError.message).toLowerCase();
    const responseError = text(gaxiosError.response?.data?.error).toLowerCase();
    const responseDescription = text(gaxiosError.response?.data?.error_description).toLowerCase();

    const isInvalidGrant =
      message.includes('invalid_grant') ||
      responseError === 'invalid_grant' ||
      responseDescription.includes('invalid_grant');

    if (!isInvalidGrant) {
      return false;
    }

    this.logger.error('Google OAuth devolvió invalid_grant. Se requiere volver a iniciar sesión.');
    await this.prisma.googleAuthToken.updateMany({
      where: { provider: 'google' },
      data: {
        needsReauth: true,
        lastError: text(gaxiosError.response?.data?.error_description) || text(gaxiosError.message) || 'invalid_grant',
      },
    });
    return true;
  }
}
