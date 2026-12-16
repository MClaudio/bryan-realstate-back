import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { OpenAiBalanceCheckpoint } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Gasto de OpenAI del mes y saldo estimado.
 *
 * OpenAI no expone el saldo de créditos por API. El gasto sólo se puede leer con una
 * Admin Key (OPENAI_ADMIN_KEY, permiso "Usage API") a través de la Costs API. El saldo
 * es una estimación: el que anota un administrador menos lo gastado desde entonces.
 */
export interface OpenAiBalance {
  estimatedUsd: number;
  /** Saldo anotado a mano y cuándo. */
  recordedUsd: number;
  recordedAt: string;
  /** Última vez que se pudo leer el gasto desde la anotación. */
  syncedAt: string;
  /** OpenAI no respondió: se muestra el último valor conocido. */
  stale: boolean;
}

export interface OpenAiUsageSummary {
  /** Hay OPENAI_API_KEY configurada (la IA está activa). */
  aiEnabled: boolean;
  /** Hay Admin Key para consultar costos. */
  billingAvailable: boolean;
  /** Gasto en USD desde `since`. Si hay `error`, es el último valor conocido (o null). */
  spentUsd: number | null;
  /** Límite de gasto mensual de la organización en USD, si OpenAI lo devuelve. */
  limitUsd: number | null;
  /** Inicio del mes actual (UTC), ISO. */
  since: string;
  /** Cuándo se obtuvo `spentUsd`. */
  fetchedAt: string;
  error: string | null;
  /** null mientras nadie haya anotado un saldo. */
  balance: OpenAiBalance | null;
}

interface CostsPage {
  data: Array<{ results: Array<{ amount?: { value?: number | string } }> }>;
  has_more: boolean;
  next_page: string | null;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
/** Mínimo entre actualizaciones manuales, y caché de las respuestas con error. */
const MIN_REFRESH_MS = 60 * 1000;
const MAX_PAGES = 20;
const COSTS_URL = 'https://api.openai.com/v1/organization/costs';
const SPEND_LIMIT_URL = 'https://api.openai.com/v1/organization/spend_limit';

const round2 = (value: number) => Math.round(value * 100) / 100;
const startOfUtcDay = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

/** Mensajes sin el cuerpo de la respuesta de OpenAI, que puede incluir parte de la clave. */
const costsErrorMessage = (status: number) => {
  if (status === 401) return 'La Admin Key de OpenAI no es válida';
  if (status === 403) return 'La Admin Key no tiene permiso para consultar costos';
  if (status === 429) return 'OpenAI limitó las consultas; se reintentará en unos minutos';
  return `OpenAI respondió con un error (${status})`;
};

@Injectable()
export class OpenAiUsageService {
  private readonly logger = new Logger(OpenAiUsageService.name);
  private cache: { value: OpenAiUsageSummary; expiresAt: number; builtAt: number } | null = null;
  /** Cambia al invalidar, para no cachear una consulta que empezó antes. */
  private generation = 0;
  private lastMonth: { since: string; spentUsd: number; fetchedAt: string } | null = null;
  /** Se activa si OpenAI rechaza el GET de spend_limit (p. ej. 403 por permisos de la Admin Key). */
  private spendLimitUnavailable = false;

  constructor(private readonly prisma: PrismaService) {}

  async getSummary(): Promise<OpenAiUsageSummary> {
    if (this.cache && this.cache.expiresAt > Date.now()) return this.cache.value;

    const generation = this.generation;
    const value = await this.buildSummary();
    // Los errores se cachean menos tiempo para reintentar pronto.
    const ttl = value.error ? MIN_REFRESH_MS : CACHE_TTL_MS;
    if (generation === this.generation) {
      this.cache = { value, expiresAt: Date.now() + ttl, builtAt: Date.now() };
    }
    return value;
  }

  /** Actualización manual: vuelve a consultar OpenAI, como mucho una vez por minuto. */
  async refresh(): Promise<OpenAiUsageSummary> {
    if (this.cache && Date.now() - this.cache.builtAt >= MIN_REFRESH_MS) this.invalidate();
    return this.getSummary();
  }

  async saveBalance(balanceUsd: number, userId: string | null): Promise<OpenAiUsageSummary> {
    const adminKey = this.adminKey();
    if (!adminKey) {
      throw new BadRequestException('Configura OPENAI_ADMIN_KEY en el backend para llevar el saldo');
    }

    const recordedAt = new Date();
    let dayBaselineUsd: number;
    try {
      dayBaselineUsd = await this.fetchCosts(adminKey, startOfUtcDay(recordedAt));
    } catch (error) {
      // Sin la línea base se restaría dos veces el gasto de hoy.
      throw new ServiceUnavailableException(`No se guardó el saldo. ${this.describe(error)}`);
    }

    await this.prisma.openAiBalanceCheckpoint.create({
      data: {
        balanceUsd,
        dayBaselineUsd,
        recordedAt,
        recordedById: userId,
        lastSpentUsd: 0,
        lastSyncedAt: recordedAt,
      },
    });
    this.invalidate();
    return this.getSummary();
  }

  private invalidate() {
    this.generation++;
    this.cache = null;
  }

  private adminKey() {
    return process.env.OPENAI_ADMIN_KEY?.trim() || null;
  }

  private describe(error: unknown) {
    // fetch lanza TypeError o TimeoutError cuando no hay conexión.
    if (!(error instanceof Error) || error.name === 'TypeError' || error.name === 'TimeoutError') {
      return 'No se pudo conectar con OpenAI';
    }
    return error.message;
  }

  private async buildSummary(): Promise<OpenAiUsageSummary> {
    const adminKey = this.adminKey();
    const now = new Date();
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

    const summary: OpenAiUsageSummary = {
      aiEnabled: Boolean(process.env.OPENAI_API_KEY?.trim()),
      billingAvailable: Boolean(adminKey),
      spentUsd: null,
      limitUsd: null,
      since,
      fetchedAt: now.toISOString(),
      error: null,
      balance: null,
    };

    const checkpoint = await this.prisma.openAiBalanceCheckpoint.findFirst({
      orderBy: { recordedAt: 'desc' },
    });

    if (adminKey) {
      try {
        const [spent, limitUsd] = await Promise.all([
          this.fetchCosts(adminKey, new Date(since)),
          this.fetchSpendLimit(adminKey),
        ]);
        summary.spentUsd = round2(spent);
        summary.limitUsd = limitUsd;
        this.lastMonth = { since, spentUsd: summary.spentUsd, fetchedAt: summary.fetchedAt };
      } catch (error) {
        summary.error = this.describe(error);
        this.logger.warn(`No se pudo consultar el gasto de OpenAI: ${summary.error}`);
        if (this.lastMonth?.since === since) {
          summary.spentUsd = this.lastMonth.spentUsd;
          summary.fetchedAt = this.lastMonth.fetchedAt;
        }
      }
    }

    if (checkpoint) summary.balance = await this.buildBalance(checkpoint, adminKey, now);
    return summary;
  }

  private async buildBalance(
    checkpoint: OpenAiBalanceCheckpoint,
    adminKey: string | null,
    now: Date,
  ): Promise<OpenAiBalance> {
    let spent = Number(checkpoint.lastSpentUsd ?? 0);
    let syncedAt = checkpoint.lastSyncedAt ?? checkpoint.recordedAt;
    let stale = true;

    if (adminKey) {
      try {
        const total = await this.fetchCosts(adminKey, startOfUtcDay(checkpoint.recordedAt));
        spent = Math.max(0, total - Number(checkpoint.dayBaselineUsd));
        syncedAt = now;
        stale = false;
        await this.prisma.openAiBalanceCheckpoint.update({
          where: { id: checkpoint.id },
          data: { lastSpentUsd: spent, lastSyncedAt: now },
        });
      } catch (error) {
        this.logger.warn(`No se pudo actualizar el saldo de OpenAI: ${this.describe(error)}`);
      }
    }

    const recordedUsd = Number(checkpoint.balanceUsd);
    return {
      estimatedUsd: Math.max(0, round2(recordedUsd - spent)),
      recordedUsd,
      recordedAt: checkpoint.recordedAt.toISOString(),
      syncedAt: syncedAt.toISOString(),
      stale,
    };
  }

  /** Suma en USD de los buckets diarios desde `since`. Nunca devuelve un total parcial. */
  private async fetchCosts(adminKey: string, since: Date): Promise<number> {
    const startTime = Math.floor(since.getTime() / 1000);
    let page: string | null = null;
    let total = 0;

    for (let i = 0; i < MAX_PAGES; i++) {
      const params = new URLSearchParams({
        start_time: String(startTime),
        bucket_width: '1d',
        limit: '180',
      });
      if (page) params.set('page', page);

      const res = await fetch(`${COSTS_URL}?${params.toString()}`, {
        headers: { Authorization: `Bearer ${adminKey}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(costsErrorMessage(res.status));

      const json = (await res.json()) as CostsPage;
      for (const bucket of json.data ?? []) {
        for (const result of bucket.results ?? []) {
          total += Number(result.amount?.value ?? 0);
        }
      }

      if (!json.has_more) return total;
      if (!json.next_page) break;
      page = json.next_page;
    }

    throw new Error('OpenAI devolvió el gasto incompleto');
  }

  /**
   * Límite mensual de gasto (Settings > Limits). OpenAI documenta el POST de este
   * endpoint pero no el GET, así que se lee de forma tolerante: si falla o no trae
   * `threshold_amount` (en centavos) se devuelve null y sólo se muestra el gasto.
   */
  private async fetchSpendLimit(adminKey: string): Promise<number | null> {
    if (this.spendLimitUnavailable) return null;
    try {
      const res = await fetch(SPEND_LIMIT_URL, {
        headers: { Authorization: `Bearer ${adminKey}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        // 401/403/404: la Admin Key no puede leerlo. No se reintenta en cada ciclo de caché.
        if ([401, 403, 404].includes(res.status)) this.spendLimitUnavailable = true;
        this.logger.debug(`Spend limit no disponible (${res.status})`);
        return null;
      }
      const json = (await res.json()) as Record<string, unknown>;
      const candidate = (Array.isArray(json.data) ? json.data[0] : (json.data ?? json)) as
        | { threshold_amount?: unknown }
        | undefined;
      const cents = Number(candidate?.threshold_amount);
      return Number.isFinite(cents) && cents > 0 ? cents / 100 : null;
    } catch {
      return null;
    }
  }
}
