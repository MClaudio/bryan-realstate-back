jest.mock('web-push', () => ({ setVapidDetails: jest.fn(), sendNotification: jest.fn() }));

import * as webpush from 'web-push';
import { LeadStage, UserType } from '@prisma/client';
import { WebPushService } from './web-push.service';
import { NotificationsService } from './notifications.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';

const send = webpush.sendNotification as unknown as jest.Mock;

const config = (env: Record<string, string>) => ({ get: (k: string) => env[k] });
const VAPID = { VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', VAPID_SUBJECT: 'mailto:a@b.c' };

function pushWorld(env: Record<string, string> = VAPID) {
  const subs = [
    { id: 's1', userId: 'u1', endpoint: 'https://push/1', p256dh: 'k1', auth: 'a1' },
    { id: 's2', userId: 'u1', endpoint: 'https://push/2', p256dh: 'k2', auth: 'a2' },
  ];
  const prisma = {
    pushSubscription: {
      findMany: jest.fn(async () => subs),
      update: jest.fn(async () => ({})),
      delete: jest.fn(async () => ({})),
    },
  };
  return { push: new WebPushService(prisma as never, config(env) as never), prisma };
}

describe('WebPushService', () => {
  beforeEach(() => send.mockReset());

  it('envía a todos los dispositivos del usuario y borra la suscripción vencida (410)', async () => {
    const { push, prisma } = pushWorld();
    send.mockResolvedValueOnce({}).mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }));
    await expect(push.sendToUser('u1', { title: 'T', body: 'B', url: '/admin/leads/1' })).resolves.toEqual({ sent: 1, removed: 1 });
    expect(prisma.pushSubscription.delete).toHaveBeenCalledWith({ where: { id: 's2' } });
    expect(JSON.parse(send.mock.calls[0][1])).toEqual({ title: 'T', body: 'B', url: '/admin/leads/1' });
  });

  it('sin claves VAPID no envía ni lanza', async () => {
    const { push } = pushWorld({});
    await expect(push.sendToUser('u1', { title: 'T', body: 'B' })).resolves.toEqual({ sent: 0, removed: 0 });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('NotificationsService.createForUser + push', () => {
  const make = () => {
    const prisma = { notification: { create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'n1', ...data })) } };
    const gateway = { emitToUser: jest.fn() };
    const webPush = { sendToUser: jest.fn(async () => ({ sent: 1, removed: 0 })) };
    return { service: new NotificationsService(prisma as never, gateway as never, webPush as never), gateway, webPush };
  };

  it('con push: true también envía la notificación del navegador', async () => {
    const { service, gateway, webPush } = make();
    await service.createForUser({ userId: 'u1', title: 'Te asignaron un lead', message: 'FB-1', path: '/admin/leads/1', entityType: 'lead', entityId: '1', push: true });
    expect(gateway.emitToUser).toHaveBeenCalled();
    expect(webPush.sendToUser).toHaveBeenCalledWith('u1', { title: 'Te asignaron un lead', body: 'FB-1', url: '/admin/leads/1', tag: 'lead:1' });
  });

  it('sin push solo queda en la plataforma; un error de push no corta la notificación', async () => {
    const { service, webPush } = make();
    await service.createForUser({ userId: 'u1', title: 'x', message: 'y' });
    expect(webPush.sendToUser).not.toHaveBeenCalled();
    webPush.sendToUser.mockRejectedValueOnce(new Error('caído'));
    await expect(service.createForUser({ userId: 'u1', title: 'x', message: 'y', push: true })).resolves.toMatchObject({ id: 'n1' });
  });
});

describe('CaptureCoreService.notifyStageChange', () => {
  const make = () => {
    const prisma = { user: { findMany: jest.fn(async () => [{ id: 'admin-1' }, { id: 'admin-2' }]) } };
    const notifications = { createForUser: jest.fn(async () => ({})) };
    return { core: new CaptureCoreService(prisma as never, notifications as never), prisma, notifications };
  };
  const lead = { id: 'l1', refCode: 'FB-1', firstName: 'Claudio', lastName: null, assignedUserId: 'asesor-1' };

  it('avisa al asesor del lead, con push', async () => {
    const { core, notifications } = make();
    await core.notifyStageChange(lead, LeadStage.INTERESADO, LeadStage.CITA_AGENDADA, null);
    expect(notifications.createForUser).toHaveBeenCalledTimes(1);
    expect(notifications.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'asesor-1', title: 'Lead Claudio: Cita agendada', push: true, path: '/admin/leads/l1' }),
    );
  });

  it('no avisa a quien hizo el cambio', async () => {
    const { core, notifications } = make();
    await core.notifyStageChange(lead, LeadStage.INTERESADO, LeadStage.PERDIDO, 'asesor-1');
    expect(notifications.createForUser).not.toHaveBeenCalled();
  });

  it('sin asesor: a los administradores activos (menos al que lo cambió)', async () => {
    const { core, prisma, notifications } = make();
    await core.notifyStageChange({ ...lead, assignedUserId: null }, LeadStage.NUEVO, LeadStage.INTERESADO, 'admin-2');
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { type: UserType.ADMIN, isActive: true } }));
    expect(notifications.createForUser.mock.calls.map((c) => (c as unknown as [{ userId: string }])[0].userId)).toEqual(['admin-1']);
  });

  it('misma etapa: no avisa', async () => {
    const { core, notifications } = make();
    await core.notifyStageChange(lead, LeadStage.INTERESADO, LeadStage.INTERESADO, null);
    expect(notifications.createForUser).not.toHaveBeenCalled();
  });
});
