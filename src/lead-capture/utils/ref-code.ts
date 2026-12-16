import { randomInt } from 'crypto';
import { LeadChannel } from '@prisma/client';

/** Sin caracteres ambiguos (0/O, 1/I/L) para que el cliente pueda escribirlo sin errores. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const REF_CODE_REGEX = /\b(FB|IG|TK|WA)-([A-HJ-NP-Z2-9]{5})\b/i;

export const refPrefixFor = (channel: LeadChannel): 'FB' | 'IG' | 'TK' | 'WA' => {
  switch (channel) {
    case LeadChannel.FACEBOOK_COMMENT:
    case LeadChannel.MESSENGER:
      return 'FB';
    case LeadChannel.INSTAGRAM_COMMENT:
    case LeadChannel.INSTAGRAM:
      return 'IG';
    case LeadChannel.TIKTOK_COMMENT:
    case LeadChannel.TIKTOK_DM:
      return 'TK';
    default:
      return 'WA';
  }
};

export const generateRefCode = (channel: LeadChannel): string => {
  let body = '';
  for (let i = 0; i < 5; i += 1) body += ALPHABET[randomInt(ALPHABET.length)];
  return `${refPrefixFor(channel)}-${body}`;
};

/** Devuelve el primer código de referencia que aparezca en el texto, normalizado en mayúsculas. */
export const findRefCode = (text: string | null | undefined): string | null => {
  const m = REF_CODE_REGEX.exec(String(text ?? ''));
  return m ? `${m[1].toUpperCase()}-${m[2].toUpperCase()}` : null;
};
