import { IdentityKind, LeadChannel } from '@prisma/client';
import type { Conversation, Lead } from '@prisma/client';
import { ChatwootProcessor } from './chatwoot.processor';
import { ClientFlowService, WEB_CHAT_MAX_PER_CONVERSATION_HOUR, WEB_CHAT_MAX_TOTAL_HOUR } from './client-flow.service';
import type { ChatwootEventData } from './dto/chatwoot.dto';

/** Chat de la página web (bandeja Website de Chatwoot). */
describe('chat de la página web', () => {
  const processor = new ChatwootProcessor(
    ...(Array.from({ length: 11 }, () => ({})) as ConstructorParameters<typeof ChatwootProcessor>),
  ) as unknown as {
    channelOf(t: string | undefined, line: null): LeadChannel | null;
    identityFor(c: LeadChannel, d: Partial<ChatwootEventData>): { kind: IdentityKind; externalId: string } | null;
    webContactData(c: LeadChannel, lead: Partial<Lead>, d: Partial<ChatwootEventData>): Record<string, unknown>;
  };

  it('la bandeja Website es el canal WEB_CHAT', () => {
    expect(processor.channelOf('Channel::WebWidget', null)).toBe(LeadChannel.WEB_CHAT);
  });

  it('identifica al visitante por su sesión del chat, nunca por el teléfono del formulario', () => {
    const id = processor.identityFor(LeadChannel.WEB_CHAT, {
      contact: { id: 7, phone: '+593991234567', sourceId: 'a1b2-c3' },
    });
    expect(id).toEqual({ kind: IdentityKind.WEB_VISITOR, externalId: 'a1b2-c3' });
    expect(processor.identityFor(LeadChannel.WEB_CHAT, { contact: { id: 7 } })).toEqual({
      kind: IdentityKind.WEB_VISITOR,
      externalId: 'cw-contact:7',
    });
  });

  it('guarda en el lead el teléfono y el correo del formulario solo si aún no los tiene', () => {
    const data = { contact: { id: 7, phone: '0991234567', email: ' Ana@Correo.com ' } };
    expect(processor.webContactData(LeadChannel.WEB_CHAT, { phone: null, email: null }, data)).toEqual({
      phone: '+593991234567',
      email: 'ana@correo.com',
    });
    expect(processor.webContactData(LeadChannel.WEB_CHAT, { phone: '+593900000000', email: 'x@y.com' }, data)).toEqual({});
    expect(processor.webContactData(LeadChannel.MESSENGER, { phone: null, email: null }, data)).toEqual({});
  });

  describe('límite de mensajes que atiende la IA', () => {
    const conversation = { id: 'c1', channel: LeadChannel.WEB_CHAT, botPaused: false } as Conversation;
    const lead = { botPaused: false } as Lead;
    const flow = (perConversation: number, total: number) => {
      const count = jest.fn(({ where }: { where: { conversationId?: string } }) =>
        Promise.resolve(where.conversationId ? perConversation : total),
      );
      const prisma = { leadCaptureSettings: { findFirst: () => Promise.resolve(null) }, message: { count } };
      const config = { get: () => 'true' };
      return new ClientFlowService(config as never, prisma as never);
    };

    it('responde dentro del límite', async () => {
      await expect(flow(5, 50).shouldAgentReply(null, conversation, lead)).resolves.toEqual({ reply: true });
    });

    it('deja de responder si una conversación supera el límite por hora', async () => {
      await expect(
        flow(WEB_CHAT_MAX_PER_CONVERSATION_HOUR + 1, 50).shouldAgentReply(null, conversation, lead),
      ).resolves.toEqual({ reply: false, reason: 'web_rate_limited' });
    });

    it('deja de responder si todo el chat de la web supera el límite por hora', async () => {
      await expect(flow(3, WEB_CHAT_MAX_TOTAL_HOUR + 1).shouldAgentReply(null, conversation, lead)).resolves.toEqual({
        reply: false,
        reason: 'web_rate_limited',
      });
    });

    it('no limita los otros canales', async () => {
      const other = { ...conversation, channel: LeadChannel.MESSENGER } as Conversation;
      await expect(flow(999, 9999).shouldAgentReply(null, other, lead)).resolves.toEqual({ reply: true });
    });
  });
});
