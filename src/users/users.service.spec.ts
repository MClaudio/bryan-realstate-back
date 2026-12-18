import { ConflictException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';

const build = async () => {
  const user = { id: 'u1', username: 'ana', type: 'ADVISOR', isActive: true, password: await bcrypt.hash('actual-123456', 4) };
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue(user),
      update: jest.fn().mockResolvedValue({ id: 'u1', username: 'ana', type: 'ADVISOR', tokenVersion: 1 }),
    },
  };
  return { prisma, service: new UsersService(prisma as any) };
};

describe('UsersService.changePassword', () => {
  it('no deja cambiar la contraseña de otro usuario sin permiso sobre Usuarios', async () => {
    const { service, prisma } = await build();
    await expect(
      service.changePassword('u1', { newPassword: 'nueva-clave-1' }, { userId: 'otro' }, false),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('exige la contraseña actual para cambiar la propia', async () => {
    const { service } = await build();
    await expect(
      service.changePassword('u1', { newPassword: 'nueva-clave-1' }, { userId: 'u1' }, false),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.changePassword('u1', { newPassword: 'nueva-clave-1', currentPassword: 'mala' }, { userId: 'u1' }, false),
    ).rejects.toThrow(ConflictException);
  });

  it('cambia la propia con la actual e invalida las sesiones anteriores', async () => {
    const { service, prisma } = await build();
    await service.changePassword('u1', { newPassword: 'nueva-clave-1', currentPassword: 'actual-123456' }, { userId: 'u1' }, false);
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data.tokenVersion).toEqual({ increment: 1 });
    expect(await bcrypt.compare('nueva-clave-1', data.password)).toBe(true);
  });

  it('con permiso de edición puede cambiar la de otro', async () => {
    const { service, prisma } = await build();
    await service.changePassword('u1', { newPassword: 'nueva-clave-1' }, { userId: 'admin' }, true);
    expect(prisma.user.update).toHaveBeenCalled();
  });
});

describe('UsersService.create', () => {
  it('rechaza el alta sin perfil (ya no se asigna ADMIN por omisión)', async () => {
    const prisma = { user: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn() } };
    const service = new UsersService(prisma as any);
    await expect(service.create({ username: 'x', email: 'x@x.com', ruc: '0123456789', password: 'clave-larga-1' } as any)).rejects.toThrow(
      /perfil/,
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
