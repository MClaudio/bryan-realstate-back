import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import * as jwt from 'jsonwebtoken';
import { timingSafeEqual } from 'crypto';
import { REDIS_CLIENT } from '../redis/redis.module';
import {
  INTERNAL_AUDIENCE,
  INTERNAL_ISSUER,
  InternalClaims,
  MAX_TOKEN_LIFETIME_SECONDS,
  sha256Hex,
} from './internal-signature';

const safeEqual = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Autentica las llamadas de n8n a /api/internal/* (ver internal-signature.ts): JWT HS256 de vida
 * corta, atado al método, la ruta y el hash del body, con `jti` de un solo uso en Redis.
 * Además nginx devuelve 404 en /api/internal/ desde el dominio público. Falla cerrado sin Redis.
 */
@Injectable()
export class InternalAuthGuard implements CanActivate {
  private readonly logger = new Logger(InternalAuthGuard.name);

  constructor(
    private readonly config: ConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.config.get<string>('LEAD_CAPTURE_ENABLED') !== 'true') {
      throw new NotFoundException();
    }
    const secret = this.config.get<string>('N8N_HMAC_SECRET') ?? '';
    const req = context.switchToHttp().getRequest();
    const path = String(req.originalUrl ?? req.url ?? '');

    const header = String(req.headers['authorization'] ?? '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new UnauthorizedException('Falta el token interno.');

    let claims: InternalClaims;
    try {
      claims = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        audience: INTERNAL_AUDIENCE,
        issuer: INTERNAL_ISSUER,
        clockTolerance: 30,
      }) as InternalClaims;
    } catch (error) {
      this.logger.warn(
        `Token interno inválido en ${req.method} ${path}: ${error instanceof Error ? error.message : error}`,
      );
      throw new UnauthorizedException('Token interno inválido.');
    }

    if (
      typeof claims.iat !== 'number' ||
      typeof claims.exp !== 'number' ||
      claims.exp - claims.iat > MAX_TOKEN_LIFETIME_SECONDS
    ) {
      throw new UnauthorizedException('Token interno con vigencia no permitida.');
    }
    if (
      typeof claims.jti !== 'string' ||
      !/^[A-Za-z0-9_.:-]{8,128}$/.test(claims.jti)
    ) {
      throw new UnauthorizedException('Token interno sin jti válido.');
    }
    if (String(claims.m).toUpperCase() !== String(req.method).toUpperCase()) {
      throw new UnauthorizedException('Token interno para otro método.');
    }
    if (typeof claims.p !== 'string' || !safeEqual(claims.p, path)) {
      throw new UnauthorizedException('Token interno para otra ruta.');
    }
    const rawBody: Buffer = req.rawBody ?? Buffer.alloc(0);
    if (typeof claims.bh !== 'string' || !safeEqual(claims.bh, sha256Hex(rawBody))) {
      throw new UnauthorizedException('El body no coincide con el firmado.');
    }

    let stored: string | null;
    try {
      const ttl = Math.max(60, claims.exp - Math.floor(Date.now() / 1000) + 60);
      stored = await this.redis.set(`bre:jti:${claims.jti}`, '1', 'EX', ttl, 'NX');
    } catch {
      throw new ServiceUnavailableException(
        'No se pudo verificar el token (Redis no disponible).',
      );
    }
    if (stored !== 'OK') throw new UnauthorizedException('Token interno ya usado.');
    return true;
  }
}
