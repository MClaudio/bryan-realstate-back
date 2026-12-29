import { IdentityKind } from '@prisma/client';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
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

/**
 * Teléfono de WhatsApp del lead: el del chat si escribe por WhatsApp; si escribe por Messenger/Instagram,
 * el que dio y quedó en su cliente (guardar_datos_cliente → phone).
 */
export const leadPhone = (lead: {
  identity: { kind: IdentityKind; externalId: string };
  client: { phone: string } | null;
  phone?: string | null;
}): string | null =>
  lead.identity.kind === IdentityKind.PHONE ? lead.identity.externalId : lead.client?.phone || lead.phone || null;

const COUNTRY_LABEL: Record<string, string> = { EC: 'Ecuador', US: 'Estados Unidos' };

/** Dónde vive según el país de su número. Solo los países con requisitos de crédito propios; otro = null. */
export const countryFromPhone = (phone: string | null | undefined): string | null => {
  const e164 = toE164(phone);
  const country = e164 ? parsePhoneNumberFromString(e164)?.country : undefined;
  return (country && COUNTRY_LABEL[country]) || null;
};

/** Últimos 9 dígitos: compara números guardados en formatos distintos (09…, +5939…, 5939…). */
export const phoneTail = (raw: string | null | undefined): string =>
  String(raw ?? '')
    .replace(/\D/g, '')
    .slice(-9);

export const isGroupOrBroadcastJid = (jid: string | null | undefined): boolean =>
  /@(g\.us|broadcast|newsletter)$/.test(String(jid ?? ''));
