import { Injectable, Module, UnauthorizedException } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { createHmac } from 'crypto';

export type TokenType = 'access' | 'refresh';

export interface SessionClaims {
  sub: string;
  username: string;
  type: string;
  /** Tipo de token: uno de refresco nunca vale como acceso, ni al revés. */
  typ: TokenType;
  /** tokenVersion del usuario al emitirlo. */
  tv: number;
}

export interface TokenSubject {
  id: string;
  username: string;
  type: string;
  tokenVersion: number;
}

/**
 * Secreto de los tokens de refresco: JWT_REFRESH_SECRET si está definido; si no, uno derivado
 * de JWT_SECRET (nunca el mismo valor que firma los tokens de acceso).
 */
export const refreshSecret = (config: ConfigService): string => {
  const explicit = (config.get<string>('JWT_REFRESH_SECRET') ?? '').trim();
  if (explicit) return explicit;
  return createHmac('sha256', config.getOrThrow<string>('JWT_SECRET')).update('bre:refresh-token:v1').digest('hex');
};

@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  signPair(user: TokenSubject): { access_token: string; refresh_token: string } {
    const base = { username: user.username, sub: user.id, type: user.type, tv: user.tokenVersion };
    return {
      access_token: this.jwt.sign({ ...base, typ: 'access' }),
      refresh_token: this.jwt.sign(
        { ...base, typ: 'refresh' },
        {
          secret: refreshSecret(this.config),
          expiresIn: (this.config.get<string>('JWT_REFRESH_EXPIRATION') || '7d') as any,
        },
      ),
    };
  }

  verifyRefresh(token: string): SessionClaims {
    let claims: SessionClaims;
    try {
      claims = this.jwt.verify(token, { secret: refreshSecret(this.config), algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }
    if (claims.typ !== 'refresh' || !claims.sub) {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }
    return claims;
  }
}

@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { algorithm: 'HS256', expiresIn: (config.get<string>('JWT_EXPIRATION') || '1d') as any },
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [TokensService],
  exports: [TokensService, JwtModule],
})
export class TokensModule {}
