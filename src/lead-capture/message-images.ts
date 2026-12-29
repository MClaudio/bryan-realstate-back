import { MessageSender } from '@prisma/client';
import { SHARED_POST_TYPE } from './shared-post.service';

/** Qué es la imagen, según la IA (HandoffNoteAiService). */
export const IMAGE_KINDS = [
  'captura',
  'foto',
  'documento',
  'sticker',
  'otro',
] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];

/** Imagen tal como queda en `messages.attachments`. `kind` y `description` los agrega IncomingImagesService. */
export interface ImageAttachment {
  type?: string;
  url?: string | null;
  kind?: ImageKind;
  description?: string;
}

/** Lo que guardan los procesadores como texto cuando la imagen llega sin nada escrito. */
export const IMAGE_LABEL = '[image]';
/** Un archivo (PDF, Word…): Chatwoot lo llama "file" y Evolution "document". */
const FILE_TYPES = ['file', 'document'];
const LABELS = [IMAGE_LABEL, ...FILE_TYPES.map((t) => `[${t}]`)];

const list = (attachments: unknown): ImageAttachment[] =>
  Array.isArray(attachments)
    ? (attachments as (ImageAttachment | null)[]).filter(
        (a): a is ImageAttachment => !!a && typeof a === 'object',
      )
    : [];

/**
 * Imágenes del cliente que debe revisar una persona. No cuentan los stickers ni la miniatura de una publicación
 * nuestra ya identificada: de esa el agente sí sabe de qué propiedad habla.
 */
export const imagesOf = (attachments: unknown): ImageAttachment[] => {
  const all = list(attachments);
  const identified = all.some(
    (a) =>
      a.type === SHARED_POST_TYPE &&
      !!(a as { propertyId?: string | null }).propertyId,
  );
  if (identified) return [];
  return all.filter((a) => a.type === 'image' && a.kind !== 'sticker');
};

/** Archivos del cliente. No se leen: los abre una persona. */
export const documentsOf = (attachments: unknown): ImageAttachment[] =>
  list(attachments).filter((a) => FILE_TYPES.includes(a.type ?? ''));

/** Una sola línea y sin corchetes: el texto de una imagen no debe poder imitar las marcas del historial. */
const clean = (text: string): string =>
  text.replace(/[[\]]/g, ' ').replace(/\s+/g, ' ').trim();

/** Nota para el agente junto al mensaje con imagen. */
export const imageNote = (attachments: unknown): string =>
  imagesOf(attachments)
    .map((a) => {
      const description = clean(a.description ?? '');
      return description
        ? `[Envió una imagen: ${description}]`
        : '[Envió una imagen]';
    })
    .join(' ');

/** Lo que escribió el cliente, sin la etiqueta que ponemos cuando la imagen o el archivo llegan solos. */
export const captionOf = (content: string | null | undefined): string => {
  const text = (content ?? '').trim();
  return LABELS.includes(text) ? '' : text;
};

/** Foto de una propiedad que envió el asistente (AgentMediaService o el eco de Chatwoot). */
export const isBotPhoto = (m: {
  senderType: MessageSender;
  content?: string | null;
}): boolean =>
  m.senderType === MessageSender.BOT && m.content?.trim() === IMAGE_LABEL;

/** Agrupa las fotos seguidas del asistente en una línea: diez fotos no deben desplazar la conversación. */
export const collapseBotPhotos = <
  T extends { senderType: MessageSender; content: string | null },
>(
  messages: T[],
): T[] => {
  const out: T[] = [];
  let count = 0;
  for (const m of messages) {
    if (!isBotPhoto(m)) {
      count = 0;
      out.push(m);
      continue;
    }
    count += 1;
    if (count > 1) out.pop();
    out.push({
      ...m,
      attachments: null,
      content: `[Le enviaste ${count === 1 ? '1 foto' : `${count} fotos`} de la propiedad]`,
    });
  }
  return out;
};

/** Texto del mensaje para el agente: lo que escribió el cliente y, si envió una imagen, qué se ve en ella. */
export const messageTextForAgent = (
  content: string | null | undefined,
  attachments: unknown,
): string => {
  const sticker = list(attachments).some(
    (a) => a.type === 'image' && a.kind === 'sticker',
  );
  const note =
    [
      imageNote(attachments),
      ...documentsOf(attachments).map(() => '[Envió un archivo]'),
    ]
      .filter(Boolean)
      .join(' ') || (sticker ? '[Envió un sticker]' : '');
  if (!note) return content ?? '';
  return [captionOf(content), note].filter(Boolean).join(' ');
};
