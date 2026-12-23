/**
 * Evento de Chatwoot normalizado por n8n (BRE-30) DESPUÉS de releerlo en la API de Chatwoot
 * (un payload falso no llega aquí). Se valida en el procesador; el endpoint usa InboundEventDto.
 */
export interface ChatwootEventData {
  event: 'message_created' | 'conversation_status_changed' | 'conversation_updated';
  conversation: {
    id: number;
    inboxId: number;
    status: 'open' | 'pending' | 'resolved' | 'snoozed';
    labels?: string[];
    /** Channel::Whatsapp | Channel::FacebookPage | Channel::Instagram | Channel::WebWidget | Channel::Api … */
    channelType?: string;
    assigneeName?: string | null;
  };
  contact?: {
    id: number;
    name?: string | null;
    phone?: string | null;
    /** Correo del contacto (chat de la web: el que dejó en el formulario del chat) */
    email?: string | null;
    /** PSID / IGSID / sesión del chat de la web (source_id del contact_inbox) */
    sourceId?: string | null;
    identifier?: string | null;
  };
  message?: {
    id: number;
    content?: string | null;
    messageType: 'incoming' | 'outgoing' | 'activity' | 'template';
    private?: boolean;
    senderType?: 'contact' | 'user' | 'agent_bot' | null;
    createdAt?: number | string;
    /** title: texto de la publicación cuando el cliente comparte una de Facebook (fallback_title) */
    attachments?: { fileType?: string; dataUrl?: string; title?: string | null }[];
    transcription?: string | null;
    /** content_attributes.external_id: "evo:…" cuando lo publicó el espejo BRE-36 (anti-bucle) */
    externalId?: string | null;
    /** Anuncio Click-to-WhatsApp (si Chatwoot lo expone) */
    referralSourceId?: string | null;
  };
}
