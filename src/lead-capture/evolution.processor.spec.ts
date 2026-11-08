import { WhatsappLineCode } from '@prisma/client';
import { EvolutionProcessor } from './evolution.processor';

const ADMIN_PHONE_JID = '593999000111@s.whatsapp.net';
const CLIENT_JID = '593987654321@s.whatsapp.net';

const lines = {
  byInstance: jest.fn(async (instance: string) =>
    instance === 'admin'
      ? { code: WhatsappLineCode.ADMIN, isActive: true }
      : instance === 'asesor'
        ? { code: WhatsappLineCode.ASESOR, isActive: true }
        : null,
  ),
};

const guard = {
  isActiveAdmin: jest.fn(async (phone: string) => phone === '+593999000111'),
  isBlacklisted: jest.fn(async (phone: string) => phone === '+593911111111'),
};

const processor = () =>
  new EvolutionProcessor(
    {} as never,
    { register: jest.fn() } as never,
    lines as never,
    guard as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

const msg = (over: Record<string, unknown>) =>
  ({
    instance: 'admin',
    messageId: 'm1',
    remoteJid: CLIENT_JID,
    fromMe: false,
    timestamp: 1_700_000_000,
    messageType: 'conversation',
    text: 'hola',
    ...over,
  }) as never;

describe('EvolutionProcessor.decideRoute', () => {
  it('ADMIN escribiendo a la línea ADMIN → Polo', async () => {
    await expect(processor().decideRoute(msg({ remoteJid: ADMIN_PHONE_JID }))).resolves.toEqual({
      route: 'polo',
    });
  });

  it('cliente escribiendo a la línea ADMIN → se ignora (la línea es solo para Polo)', async () => {
    await expect(processor().decideRoute(msg({}))).resolves.toEqual({
      route: 'ignored',
      reason: 'linea_solo_admin',
    });
  });

  it('mensajes propios en la línea ADMIN hacia un cliente también se ignoran', async () => {
    await expect(processor().decideRoute(msg({ fromMe: true }))).resolves.toMatchObject({
      route: 'ignored',
    });
  });

  it('ADMIN escribiendo a la línea ASESOR → flujo de cliente, nunca Polo', async () => {
    await expect(
      processor().decideRoute(msg({ instance: 'asesor', remoteJid: ADMIN_PHONE_JID })),
    ).resolves.toEqual({ route: 'client' });
  });

  it('respuestas de Polo a un ADMIN se ignoran', async () => {
    await expect(
      processor().decideRoute(msg({ remoteJid: ADMIN_PHONE_JID, fromMe: true })),
    ).resolves.toMatchObject({ route: 'ignored' });
  });

  it('grupos, difusiones, lista negra y líneas desconocidas se ignoran', async () => {
    const p = processor();
    await expect(p.decideRoute(msg({ remoteJid: '1203630@g.us' }))).resolves.toMatchObject({ route: 'ignored' });
    await expect(p.decideRoute(msg({ remoteJid: 'status@broadcast' }))).resolves.toMatchObject({ route: 'ignored' });
    await expect(
      p.decideRoute(msg({ instance: 'asesor', remoteJid: '593911111111@s.whatsapp.net' })),
    ).resolves.toMatchObject({ route: 'ignored', reason: 'lista_negra' });
    await expect(p.decideRoute(msg({ instance: 'otra' }))).resolves.toMatchObject({ route: 'ignored' });
  });

  it('usa el teléfono real cuando el remoteJid es un LID', async () => {
    await expect(
      processor().decideRoute(
        msg({ instance: 'asesor', remoteJid: '123456789@lid', phone: '+593987654321' }),
      ),
    ).resolves.toEqual({ route: 'client' });
  });

  it('cliente escribiendo a la línea ASESOR → flujo de cliente', async () => {
    await expect(processor().decideRoute(msg({ instance: 'asesor' }))).resolves.toEqual({
      route: 'client',
    });
  });
});
