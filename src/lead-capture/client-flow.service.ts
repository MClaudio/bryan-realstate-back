import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BotMode, Conversation, Lead, LeadChannel, MessageDirection, MessageSender, WhatsappLine } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isWithinSchedule, WeeklySchedule } from './utils/schedule';

/** Lock de Redis que existe mientras el agente IA está respondiendo en una conversación. */
export const agentLockKey = (conversationId: string): string => `bre:agent-lock:${conversationId}`;

export type AgentSkipReason =
  | 'agent_disabled'
  | 'bot_disabled'
  | 'line_off'
  | 'within_office_hours'
  | 'conversation_paused'
  | 'lead_paused'
  | 'web_rate_limited';

/**
 * Chat de la página web: cualquiera puede abrirlo sin identificarse, así que se limita cuántos mensajes atiende
 * la IA (protege el gasto de OpenAI ante abuso). Pasado el límite, la conversación sigue en Chatwoot para el equipo.
 */
export const WEB_CHAT_MAX_PER_CONVERSATION_HOUR = 40;
export const WEB_CHAT_MAX_TOTAL_HOUR = 400;

/**
 * Flujo de cliente unificado: cualquier cliente que escriba a cualquiera de las 3 líneas entra aquí.
 * Decide si el agente IA debe responder. El envío al agente (BRE-31, debounce y lock) se activa en la
 * fase 3 con LEAD_AGENT_ENABLED=true; mientras tanto solo se captura y se notifica.
 */
@Injectable()
export class ClientFlowService {
  private readonly logger = new Logger(ClientFlowService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async shouldAgentReply(
    line: WhatsappLine | null,
    conversation: Conversation,
    lead: Lead,
    now = new Date(),
  ): Promise<{ reply: boolean; reason?: AgentSkipReason }> {
    if (this.config.get<string>('LEAD_AGENT_ENABLED') !== 'true') {
      return { reply: false, reason: 'agent_disabled' };
    }
    const settings = await this.prisma.leadCaptureSettings.findFirst();
    if (settings && !settings.botEnabled) return { reply: false, reason: 'bot_disabled' };
    if (line?.botMode === BotMode.OFF) return { reply: false, reason: 'line_off' };
    if (
      line?.botMode === BotMode.AFTER_HOURS &&
      isWithinSchedule((settings?.visitHours as WeeklySchedule | null) ?? null, now)
    ) {
      return { reply: false, reason: 'within_office_hours' };
    }
    if (conversation.botPaused) return { reply: false, reason: 'conversation_paused' };
    if (lead.botPaused) return { reply: false, reason: 'lead_paused' };
    if (conversation.channel === LeadChannel.WEB_CHAT && (await this.webChatOverLimit(conversation.id, now))) {
      return { reply: false, reason: 'web_rate_limited' };
    }
    return { reply: true };
  }

  private async webChatOverLimit(conversationId: string, now: Date): Promise<boolean> {
    const since = new Date(now.getTime() - 60 * 60 * 1000);
    const incoming = { direction: MessageDirection.IN, senderType: MessageSender.CONTACT, sentAt: { gte: since } };
    const inConversation = await this.prisma.message.count({ where: { ...incoming, conversationId } });
    if (inConversation > WEB_CHAT_MAX_PER_CONVERSATION_HOUR) return true;
    const total = await this.prisma.message.count({
      where: { ...incoming, conversation: { channel: LeadChannel.WEB_CHAT } },
    });
    if (total > WEB_CHAT_MAX_TOTAL_HOUR) {
      this.logger.warn(`Chat de la web: más de ${WEB_CHAT_MAX_TOTAL_HOUR} mensajes en la última hora; la IA deja de responder en la web.`);
      return true;
    }
    return false;
  }

  /** Punto de entrada de cada mensaje entrante de un cliente. */
  async onIncoming(input: {
    line: WhatsappLine | null;
    conversation: Conversation;
    lead: Lead;
  }): Promise<void> {
    const decision = await this.shouldAgentReply(input.line, input.conversation, input.lead);
    if (!decision.reply) {
      this.logger.debug(`Agente no responde a ${input.lead.refCode}: ${decision.reason}`);
      return;
    }
    if (!this.dispatcher) {
      this.logger.warn('No hay despachador del agente registrado (AgentModule).');
      return;
    }
    // Debounce (8 s) + lock por conversación + llamada a n8n BRE-31: AgentDispatchService.
    await this.dispatcher(input.conversation.id);
  }

  private dispatcher?: (conversationId: string) => Promise<void>;

  /** Lo registra AgentDispatchService al iniciar (evita la dependencia circular entre módulos). */
  registerDispatcher(fn: (conversationId: string) => Promise<void>): void {
    this.dispatcher = fn;
  }
}
