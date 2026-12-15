import { formatPhoneNumber } from '../../utils/phoneFormatter';

/** Teléfono → E.164 (+593…) o null si no es válido. Misma regla que clientes y Google Contacts. */
export const toE164 = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const { formatted, isValid } = formatPhoneNumber(String(raw));
  return isValid ? formatted : null;
};

/** "593987654321@s.whatsapp.net" → "+593987654321". Grupos, difusiones, canales y LIDs → null. */
export const phoneFromJid = (jid: string | null | undefined): string | null => {
  if (!jid) return null;
  const [user, server] = String(jid).split('@');
  if (!user || (server && server !== 's.whatsapp.net' && server !== 'c.us')) return null;
  const digits = user.split(':')[0].replace(/\D/g, '');
  return digits ? toE164(`+${digits}`) : null;
};

/** Últimos 9 dígitos: compara números guardados en formatos distintos (09…, +5939…, 5939…). */
export const phoneTail = (raw: string | null | undefined): string =>
  String(raw ?? '')
    .replace(/\D/g, '')
    .slice(-9);

export const isGroupOrBroadcastJid = (jid: string | null | undefined): boolean =>
  /@(g\.us|broadcast|newsletter)$/.test(String(jid ?? ''));
