import { ProviderApiError } from './credential-types';

export type FetchFn = typeof fetch;

/**
 * Llamada HTTP a Meta o TikTok que devuelve el JSON o lanza ProviderApiError con el código del proveedor.
 * Nunca incluye la URL en el mensaje de error (lleva tokens en la query).
 */
export async function callProvider<T>(
  fetchFn: FetchFn,
  url: string,
  init: RequestInit = {},
  timeoutMs = 20_000,
): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw new ProviderApiError(`Sin respuesta del proveedor: ${(error as Error).message}`, 0);
  }
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    body = {};
  }

  // Meta: { error: { message, code, error_subcode } }
  const metaError = body.error as { message?: string; code?: number; error_subcode?: number } | undefined;
  if (!res.ok || metaError) {
    throw new ProviderApiError(
      metaError?.message ?? `HTTP ${res.status}`,
      res.status,
      metaError?.code,
      metaError?.error_subcode,
    );
  }
  // TikTok: { code: 0, message, data } con code ≠ 0 en error (aunque el HTTP sea 200)
  if (typeof body.code === 'number' && body.code !== 0 && 'data' in body) {
    throw new ProviderApiError(String(body.message ?? 'Error de TikTok'), res.status, body.code);
  }
  return body as T;
}

export const query = (params: Record<string, string | number | undefined | null>): string =>
  new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)]),
  ).toString();
