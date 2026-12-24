import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Estado de una instancia de Evolution (open = WhatsApp vinculado). */
export type EvolutionState =
  | 'open'
  | 'connecting'
  | 'close'
  | 'not_found'
  | 'unknown';

export interface EvolutionConnectResult {
  state: EvolutionState;
  /** Imagen del QR como data URL (data:image/png;base64,…). */
  qr: string | null;
  pairingCode: string | null;
}

const TIMEOUT_MS = 10_000;
/** Evolution reintenta la descarga a los 5 s si WhatsApp falla: necesita más margen que el resto. */
const MEDIA_TIMEOUT_MS = 20_000;
const STATE_CACHE_MS = 20_000;
/** Esperas entre las consultas de estado tras un logout fallido (≈4,5 s en total). */
const LOGOUT_RECHECK_DELAYS_MS = [0, 1_500, 3_000];

interface EvolutionResponse {
  status: number;
  data: Record<string, unknown> | null;
}

/**
 * Backend → Evolution API: estado de las instancias, QR, desvincular y avisos internos del equipo (sendText por la línea ADMIN).
 * Usa EVOLUTION_API_URL + EVOLUTION_API_KEY (API Key Global) del .env; la clave nunca sale del backend.
 * Las instancias se crean y configuran en Evolution; n8n mantiene su credencial para los mensajes a clientes.
 */
@Injectable()
export class EvolutionApiService {
  private readonly logger = new Logger(EvolutionApiService.name);
  private readonly stateCache = new Map<
    string,
    { at: number; state: EvolutionState }
  >();

  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return Boolean(this.baseUrl() && this.apiKey());
  }

  /** Estado actual consultado a Evolution. Nunca lanza: si no responde → 'unknown'. */
  async connectionState(instance: string): Promise<EvolutionState> {
    if (!this.configured) return 'unknown';
    let state: EvolutionState;
    try {
      const res = await this.request(
        'GET',
        `/instance/connectionState/${encodeURIComponent(instance)}`,
      );
      if (res.status === 404) state = 'not_found';
      else if (res.status >= 400) {
        this.logger.warn(
          `Evolution connectionState(${instance}) respondió ${res.status}`,
        );
        state = 'unknown';
      } else state = parseState(res.data);
    } catch (error) {
      this.logger.warn(
        `No se pudo consultar Evolution (${instance}): ${errorMessage(error)}`,
      );
      state = 'unknown';
    }
    this.stateCache.set(instance, { at: Date.now(), state });
    return state;
  }

  /** Igual que connectionState, pero reutiliza el resultado de los últimos 20 s (para el header). */
  async cachedConnectionState(instance: string): Promise<EvolutionState> {
    const hit = this.stateCache.get(instance);
    if (hit && Date.now() - hit.at < STATE_CACHE_MS) return hit.state;
    return this.connectionState(instance);
  }

  /**
   * Envía un texto por una instancia (avisos al equipo por la línea ADMIN). Nunca lanza: devuelve ok o el motivo.
   * Mismo endpoint y formato que BRE-36 ("Enviar por Evolution"): POST /message/sendText/{instance} { number, text }.
   */
  async sendText(
    instance: string,
    phone: string,
    text: string,
  ): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
    if (!this.configured)
      return {
        ok: false,
        error:
          'Evolution no está configurado (EVOLUTION_API_URL / EVOLUTION_API_KEY)',
      };
    const number = String(phone ?? '').replace(/\D/g, '');
    if (!number) return { ok: false, error: 'teléfono vacío' };
    try {
      const res = await this.request(
        'POST',
        `/message/sendText/${encodeURIComponent(instance)}`,
        { number, text },
      );
      if (res.status >= 400) {
        const detail =
          typeof res.data?.message === 'string' ? `: ${res.data.message}` : '';
        return {
          ok: false,
          error: `Evolution respondió ${res.status}${detail}`.slice(0, 300),
        };
      }
      const keyId = (res.data as { key?: { id?: unknown } } | undefined)?.key?.id;
      return { ok: true, ...(typeof keyId === 'string' && keyId ? { messageId: keyId } : {}) };
    } catch (error) {
      return {
        ok: false,
        error: `Evolution no respondió: ${errorMessage(error)}`.slice(0, 300),
      };
    }
  }

  /**
   * Archivo de un mensaje recibido (imagen, audio…). El webhook de Evolution no lo trae. Nunca lanza: null si el
   * mensaje ya no está en Evolution, no tiene archivo o el servidor no responde.
   */
  async mediaBase64(
    instance: string,
    messageId: string,
  ): Promise<{ bytes: Buffer; mime: string } | null> {
    if (!this.configured) return null;
    try {
      const res = await this.request(
        'POST',
        `/chat/getBase64FromMediaMessage/${encodeURIComponent(instance)}`,
        { message: { key: { id: messageId } }, convertToMp4: false },
        MEDIA_TIMEOUT_MS,
      );
      const { base64, mimetype } = res.data ?? {};
      if (res.status >= 400 || typeof base64 !== 'string' || !base64) {
        this.logger.warn(
          `Evolution no entregó el archivo del mensaje (${instance}): ${res.status} ${evolutionMessage(res.data)}`.trim(),
        );
        return null;
      }
      return {
        bytes: Buffer.from(base64.replace(/^data:[^,]*,/, ''), 'base64'),
        mime: (typeof mimetype === 'string' ? mimetype : '')
          .split(';')[0]
          .trim()
          .toLowerCase(),
      };
    } catch (error) {
      this.logger.warn(
        `No se pudo pedir el archivo a Evolution (${instance}): ${errorMessage(error)}`,
      );
      return null;
    }
  }

  /** Pide a Evolution el QR para vincular la instancia. Si ya está vinculada devuelve state 'open'. */
  async connect(instance: string): Promise<EvolutionConnectResult> {
    if (!this.configured) {
      throw new ServiceUnavailableException(
        'Evolution no está configurado: faltan EVOLUTION_API_URL y EVOLUTION_API_KEY en el .env del backend.',
      );
    }
    this.stateCache.delete(instance);
    let res: EvolutionResponse;
    try {
      res = await this.request(
        'GET',
        `/instance/connect/${encodeURIComponent(instance)}`,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo pedir el QR a Evolution (${instance}): ${errorMessage(error)}`,
      );
      throw evolutionError(
        'Evolution no respondió. Revisa que el servidor esté en línea.',
      );
    }
    if (res.status === 404) {
      throw new NotFoundException(
        `La instancia "${instance}" no existe en Evolution.`,
      );
    }
    if (res.status === 401 || res.status === 403) {
      this.logger.warn(`Evolution rechazó la API Key (${res.status})`);
      throw evolutionError(
        'Evolution rechazó la API Key Global. Revisa EVOLUTION_API_KEY.',
      );
    }
    if (res.status >= 400) {
      const detail = evolutionMessage(res.data);
      this.logger.warn(
        `Evolution connect(${instance}) respondió ${res.status}${detail ? `: ${detail}` : ''}`,
      );
      throw evolutionError(`Evolution respondió con error (${res.status}).`);
    }

    const data = res.data ?? {};
    const qr = toDataUrl(data.base64);
    const pairingCode =
      typeof data.pairingCode === 'string' && data.pairingCode
        ? data.pairingCode
        : null;
    const reported = parseState(data);
    const state: EvolutionState = qr
      ? 'connecting'
      : reported === 'unknown'
        ? 'connecting'
        : reported;
    return { state, qr, pairingCode };
  }

  /**
   * Desvincula el WhatsApp de la instancia (DELETE /instance/logout/{instance}). La instancia sigue existiendo
   * en Evolution con su configuración; para volver a usarla se genera otro QR.
   */
  async logout(instance: string): Promise<{ state: EvolutionState }> {
    if (!this.configured) {
      throw new ServiceUnavailableException(
        'Evolution no está configurado: faltan EVOLUTION_API_URL y EVOLUTION_API_KEY en el .env del backend.',
      );
    }
    this.stateCache.delete(instance);
    let res: EvolutionResponse;
    try {
      res = await this.request(
        'DELETE',
        `/instance/logout/${encodeURIComponent(instance)}`,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo desvincular en Evolution (${instance}): ${errorMessage(error)}`,
      );
      throw evolutionError(
        'Evolution no respondió. Revisa que el servidor esté en línea.',
      );
    }
    if (res.status === 404) {
      throw new NotFoundException(
        `La instancia "${instance}" no existe en Evolution.`,
      );
    }
    if (res.status === 401 || res.status === 403) {
      this.logger.warn(`Evolution rechazó la API Key (${res.status})`);
      throw evolutionError(
        'Evolution rechazó la API Key Global. Revisa EVOLUTION_API_KEY.',
      );
    }
    if (res.status >= 400) {
      // Evolution responde 400 si la línea ya no estaba vinculada, y v2 suele responder 500 ("Connection Closed")
      // aunque el logout sí se hizo: se comprueba el estado real durante unos segundos antes de dar error.
      const detail = evolutionMessage(res.data);
      this.logger.warn(
        `Evolution logout(${instance}) respondió ${res.status}${detail ? `: ${detail}` : ''}`,
      );
      const state = await this.stateAfterLogout(instance);
      if (state === 'open' || state === 'unknown') {
        throw evolutionError(
          `Evolution no pudo desvincular la línea (${res.status}${detail ? `: ${detail}` : ''}). ` +
            'Inténtalo de nuevo en unos segundos o ciérrala desde el celular (Dispositivos vinculados).',
        );
      }
      this.logger.log(
        `Evolution logout(${instance}): la línea quedó en "${state}" pese al ${res.status}`,
      );
      return { state };
    }
    this.stateCache.set(instance, { at: Date.now(), state: 'close' });
    return { state: 'close' };
  }

  /** Tras un logout con error, Evolution tarda un momento en reflejar el cierre: se consulta varias veces. */
  private async stateAfterLogout(instance: string): Promise<EvolutionState> {
    let state: EvolutionState = 'unknown';
    for (const delay of LOGOUT_RECHECK_DELAYS_MS) {
      if (delay) await this.sleep(delay);
      state = await this.connectionState(instance);
      if (state !== 'open' && state !== 'unknown') return state;
    }
    return state;
  }

  /** Separado para que los tests no esperen de verdad. */
  sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private baseUrl(): string {
    return String(this.config.get<string>('EVOLUTION_API_URL') ?? '')
      .trim()
      .replace(/\/+$/, '');
  }

  private apiKey(): string {
    return String(this.config.get<string>('EVOLUTION_API_KEY') ?? '').trim();
  }

  private async request(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    body?: unknown,
    timeoutMs = TIMEOUT_MS,
  ): Promise<EvolutionResponse> {
    const res = await fetch(`${this.baseUrl()}${path}`, {
      method,
      headers: {
        apikey: this.apiKey(),
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let data: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = text ? JSON.parse(text) : null;
      data =
        parsed && typeof parsed === 'object'
          ? (parsed as Record<string, unknown>)
          : null;
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }
}

/** Evolution v1/v2: { instance: { state } } o { state }. */
export function parseState(
  data: Record<string, unknown> | null,
): EvolutionState {
  if (!data) return 'unknown';
  const nested =
    data.instance && typeof data.instance === 'object'
      ? (data.instance as Record<string, unknown>)
      : null;
  const value = nested?.state ?? data.state;
  const raw = typeof value === 'string' ? value.toLowerCase() : '';
  if (raw === 'open') return 'open';
  if (raw === 'connecting') return 'connecting';
  if (raw === 'close' || raw === 'closed' || raw === 'refused') return 'close';
  return 'unknown';
}

function toDataUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim();
  return v.startsWith('data:image') ? v : `data:image/png;base64,${v}`;
}

/**
 * Fallo de Evolution como 424 (Failed Dependency), no 502: detrás de Cloudflare un 5xx del backend se
 * reemplaza por la página de error de Cloudflare y el usuario no ve el motivo.
 */
function evolutionError(message: string): HttpException {
  return new HttpException(
    { statusCode: HttpStatus.FAILED_DEPENDENCY, message },
    HttpStatus.FAILED_DEPENDENCY,
  );
}

/** Motivo que da Evolution en un error: v2 { response: { message: string | string[] } }, v1 { message }. */
export function evolutionMessage(data: Record<string, unknown> | null): string {
  if (!data) return '';
  const response =
    data.response && typeof data.response === 'object'
      ? (data.response as Record<string, unknown>)
      : null;
  const raw = response?.message ?? data.message ?? data.error ?? '';
  const asText = (m: unknown) =>
    typeof m === 'string' ? m : (JSON.stringify(m) ?? '');
  const text = Array.isArray(raw) ? raw.map(asText).join('; ') : asText(raw);
  return text.trim().slice(0, 200);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
