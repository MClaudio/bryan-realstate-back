import { DEFAULT_GRAPH_VERSION } from '../credential-types';
import { callProvider, FetchFn, query } from '../provider-http';

export interface WhatsAppPhoneInfo {
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  /** GREEN | YELLOW | RED | UNKNOWN */
  qualityRating: string | null;
}

/** Datos del número de WhatsApp Cloud API (sirve también para comprobar que el token funciona). */
export async function whatsappPhoneInfo(
  fetchFn: FetchFn,
  input: { phoneNumberId: string; token: string; version?: string },
): Promise<WhatsAppPhoneInfo> {
  const r = await callProvider<{ display_phone_number?: string; verified_name?: string; quality_rating?: string }>(
    fetchFn,
    `https://graph.facebook.com/${input.version ?? DEFAULT_GRAPH_VERSION}/${encodeURIComponent(input.phoneNumberId)}?${query({
      fields: 'display_phone_number,verified_name,quality_rating',
      access_token: input.token,
    })}`,
  );
  return {
    displayPhoneNumber: r.display_phone_number ?? null,
    verifiedName: r.verified_name ?? null,
    qualityRating: r.quality_rating ?? null,
  };
}
