import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BotMode, Conversation, Lead, WhatsappLine } from '@prisma/client';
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
  | 'lead_paused';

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
    return { reply: true };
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
