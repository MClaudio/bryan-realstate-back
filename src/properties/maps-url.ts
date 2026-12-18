import { BadRequestException } from '@nestjs/common';

/** Únicos destinos que el backend puede consultar al resolver un enlace de Google Maps. */
const MAPS_HOSTS = ['goo.gl', 'maps.app.goo.gl', 'google.com', 'maps.google.com', 'www.google.com', 'g.co'];
const MAPS_HOST_SUFFIXES = ['.google.com', '.goo.gl'];
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 8000;

/** Valida que sea https y de Google Maps. Lanza 400 si no (anti-SSRF: nunca hosts internos ni IPs). */
export function assertMapsUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(String(raw).trim());
  } catch {
    throw new BadRequestException('La URL no es válida');
  }
  const host = u.hostname.toLowerCase();
  const allowed = MAPS_HOSTS.includes(host) || MAPS_HOST_SUFFIXES.some((s) => host.endsWith(s));
  if (u.protocol !== 'https:' || !allowed || u.username || u.password || (u.port && u.port !== '443')) {
    throw new BadRequestException('Solo se aceptan enlaces https de Google Maps');
  }
  return u;
}

/**
 * Sigue las redirecciones a mano, validando cada salto contra la lista de hosts.
 * Devuelve la respuesta final y su URL.
 */
export async function fetchMapsUrl(raw: string): Promise<{ response: Response; finalUrl: string }> {
  let current = assertMapsUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(current, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      current = assertMapsUrl(new URL(location, current).toString());
      continue;
    }
    return { response, finalUrl: current.toString() };
  }
  throw new BadRequestException('La URL tiene demasiadas redirecciones');
}
