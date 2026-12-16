import {
  ExecutionContext,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InternalAuthGuard } from './internal-auth.guard';
import { signInternalToken } from './internal-signature';

const SECRET = 'x'.repeat(48);
const PATH = '/api/internal/inbound/comment';
const BODY = '{"a":1}';

const makeConfig = (enabled = true) =>
  ({
    get: (key: string) =>
      ({
        LEAD_CAPTURE_ENABLED: enabled ? 'true' : 'false',
        N8N_HMAC_SECRET: SECRET,
      })[key],
  }) as unknown as ConfigService;

const makeRedis = (result: 'OK' | null | Error = 'OK') => ({
  set: jest.fn(async () => {
    if (result instanceof Error) throw result;
    return result;
  }),
});

const ctx = (token: string | null, body = BODY, path = PATH, method = 'POST') =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        method,
        originalUrl: path,
        headers: token ? { authorization: `Bearer ${token}` } : {},
        rawBody: Buffer.from(body),
      }),
    }),
  }) as unknown as ExecutionContext;

const guard = (redis = makeRedis(), enabled = true) =>
  new InternalAuthGuard(makeConfig(enabled), redis as never);

const valid = () => signInternalToken(SECRET, 'POST', PATH, BODY);

describe('InternalAuthGuard (JWT n8n → backend)', () => {
  it('acepta un token válido', async () => {
    await expect(guard().canActivate(ctx(valid()))).resolves.toBe(true);
  });

  it('responde 404 si la captación está apagada', async () => {
    await expect(guard(makeRedis(), false).canActivate(ctx(valid()))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rechaza sin token', async () => {
    await expect(guard().canActivate(ctx(null))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza un token firmado con otro secreto', async () => {
    const t = signInternalToken('y'.repeat(48), 'POST', PATH, BODY);
    await expect(guard().canActivate(ctx(t))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza si el body cambió después de firmar', async () => {
    await expect(guard().canActivate(ctx(valid(), '{"a":2}'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza un token emitido para otra ruta', async () => {
    await expect(
      guard().canActivate(ctx(valid(), BODY, '/api/internal/inbound/evolution')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza un token vencido', async () => {
    const t = signInternalToken(SECRET, 'POST', PATH, BODY, {
      iat: Math.floor(Date.now() / 1000) - 3600,
    });
    await expect(guard().canActivate(ctx(t))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza tokens de vida larga', async () => {
    const t = signInternalToken(SECRET, 'POST', PATH, BODY, { lifetime: 86400 });
    await expect(guard().canActivate(ctx(t))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza un jti repetido (replay)', async () => {
    await expect(guard(makeRedis(null)).canActivate(ctx(valid()))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('falla cerrado si Redis no responde', async () => {
    await expect(
      guard(makeRedis(new Error('down'))).canActivate(ctx(valid())),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
