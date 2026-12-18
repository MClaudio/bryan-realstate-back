import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

const config = { getOrThrow: () => 'x'.repeat(40) } as any;
const active = { isActive: true, tokenVersion: 2, username: 'ana', type: 'ADVISOR' };
const make = (state: any) => new JwtStrategy(config, { getAuthState: jest.fn().mockResolvedValue(state) } as any);
const claims = (over: object = {}) => ({ sub: 'u1', username: 'ana', type: 'ADVISOR', typ: 'access', tv: 2, ...over }) as any;

describe('JwtStrategy.validate', () => {
  it('acepta un token de acceso vigente', async () => {
    await expect(make(active).validate(claims())).resolves.toEqual({ userId: 'u1', username: 'ana', type: 'ADVISOR' });
  });

  it('rechaza un token de refresco usado como acceso', async () => {
    await expect(make(active).validate(claims({ typ: 'refresh' }))).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza tokens antiguos sin tipo', async () => {
    await expect(make(active).validate(claims({ typ: undefined }))).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza a un usuario desactivado', async () => {
    await expect(make({ ...active, isActive: false }).validate(claims())).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza tokens emitidos antes de cambiar la contraseña', async () => {
    await expect(make(active).validate(claims({ tv: 1 }))).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza si el usuario ya no existe', async () => {
    await expect(make(null).validate(claims())).rejects.toThrow(UnauthorizedException);
  });
});
