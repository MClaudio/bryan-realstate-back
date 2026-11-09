import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import {
  AlertTrigger,
  AlertsPreference,
  MatchLevel,
  NotificationActionType,
  Prisma,
  PropertyAlertStatus,
  PropertyStatus,
  UserType,
} from '@prisma/client';
import { Job, Queue, Worker } from 'bullmq';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT, buildRedisOptions } from '../redis/redis.module';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FilesService } from '../files/files.service';
import { PropertyAlertMessageAiService } from '../ai/property-alert-message-ai.service';
import { RecommendationsQueueService } from '../recommendations/recommendations-queue.service';
import { ContactGuardService } from '../lead-capture/contact-guard.service';
import { toE164 } from '../lead-capture/utils/phone';
import type { ContactPreferences } from '../agent/client-profile';
import type { WeeklySchedule } from '../lead-capture/utils/schedule';
import { nextAllowedSlot } from './alert-schedule';
import {
  ALERT_BUTTONS,
  AlertFacts,
  buildAlertFacts,
  factsHash,
  fallbackAlertText,
  renderAlertPreview,
  validateAlertText,
} from './alert-message';

const QUEUE = 'property-alerts';
/** Ritmo de envío: ~50 avisos por hora (cuida la calidad del número de WhatsApp). */
const SPACING_MS = 72_000;
const ACTIVE: PropertyAlertStatus[] = [
  PropertyAlertStatus.SCHEDULED,
  PropertyAlertStatus.QUEUED,
  PropertyAlertStatus.SENT,
  PropertyAlertStatus.DELIVERED,
  PropertyAlertStatus.READ,
  PropertyAlertStatus.REPLIED,
  PropertyAlertStatus.DECLINED,
];
const LEVEL_ORDER: Record<MatchLevel, number> = { ALTO: 0, MEDIO: 1, BAJO: 2 };
const POOR_QUALITY = ['RED', 'YELLOW', 'LOW', 'MEDIUM', 'FLAGGED'];

const PROPERTY_SELECT = {
  id: true,
  code: true,
  address: true,
  propertyType: true,
  status: true,
  isPublic: true,
  deletedAt: true,
  referenceSector: true,
  landArea: true,
  constructionArea: true,
  price: true,
  hasBasicServices: true,
  basicServices: true,
  publicShortDescription: true,
  alertMessageText: true,
  alertMessageHash: true,
  alertsAutoSentAt: true,
  advisorId: true,
  city: { select: { name: true } },
  files: { where: { fileType: 'image' as const }, orderBy: { sortOrder: 'asc' as const }, take: 1, select: { file: { select: { id: true, path: true } } } },
} satisfies Prisma.PropertySelect;
type PropertyRow = Prisma.PropertyGetPayload<{ select: typeof PROPERTY_SELECT }>;

export type ExclusionReason = 'opted_out' | 'blacklist' | 'sin_telefono' | 'ya_avisado';

export interface Candidate {
  clientId: string;
  name: string;
  phoneMasked: string | null;
  level: MatchLevel;
  score: number;
  explanation: string;
  preference: AlertsPreference;
  excludedReason: ExclusionReason | null;
  /** Primera hora permitida para este cliente (si tiene restricciones de contacto) */
  restrictedUntil: string | null;
  prefs: ContactPreferences | null;
  phone: string | null;
}

const maskPhone = (p: string | null) => (p ? `${p.slice(0, 4)}•••${p.slice(-3)}` : null);

/** Avisos de nuevas propiedades a clientes interesados (fase 7). Siempre por WhatsApp Cloud API. */
@Injectable()
export class PropertyAlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PropertyAlertsService.name);
  private queue?: Queue<{ alertId: string }>;
  private worker?: Worker<{ alertId: string }>;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly n8n: N8nClientService,
    private readonly notifications: NotificationsService,
    private readonly files: FilesService,
    private readonly ai: PropertyAlertMessageAiService,
    private readonly recommendations: RecommendationsQueueService,
    private readonly guard: ContactGuardService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  onModuleInit(): void {
    // Aviso automático al publicar: corre después de que el recomendador recalcula los matches.
    this.recommendations.registerPropertyHook((propertyId) => this.onPropertyRecomputed(propertyId));
    if (this.config.get<string>('LEAD_CAPTURE_ENABLED') !== 'true') return;
    const connection = buildRedisOptions(this.config);
    this.queue = new Queue(QUEUE, {
      connection,
      defaultJobOptions: { attempts: 2, backoff: { type: 'fixed', delay: 60_000 }, removeOnComplete: true, removeOnFail: 500 },
    });
    this.worker = new Worker(QUEUE, (job) => this.process(job), { connection, concurrency: 1 });
    this.worker.on('failed', (job, err) => this.logger.error(`Aviso ${job?.data.alertId ?? '?'} falló: ${err.message}`));
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  // ── Propiedad, mensaje y destinatarios ──────────────────────────────────────────────

  private async loadProperty(propertyId: string): Promise<PropertyRow> {
    const p = await this.prisma.property.findUnique({ where: { id: propertyId }, select: PROPERTY_SELECT });
    if (!p || p.deletedAt) throw new NotFoundException('Propiedad no encontrada');
    return p;
  }

  private assertPublishable(p: PropertyRow) {
    if (!p.isPublic) throw new BadRequestException('Marca la propiedad como Pública para enviar avisos.');
    if (p.status === PropertyStatus.Vendido) throw new BadRequestException('La propiedad está vendida.');
  }

  private async imageUrl(p: PropertyRow): Promise<string | null> {
    const file = p.files[0]?.file;
    if (!file) return null;
    try {
      const { url } = await this.files.getPublicUrl(file);
      return /^https?:\/\//.test(url) ? url : null;
    } catch {
      return null;
    }
  }

  /** Texto del aviso: caché si la ficha no cambió; si no, IA validada; si falla, texto sin IA. */
  async message(p: PropertyRow, regenerate = false): Promise<{ text: string; aiGenerated: boolean; facts: AlertFacts }> {
    const facts = buildAlertFacts(p);
    const hash = factsHash(facts);
    if (!regenerate && p.alertMessageText && p.alertMessageHash === hash) {
      return { text: p.alertMessageText, aiGenerated: true, facts };
    }
    let text: string | null = null;
    for (let attempt = 0; attempt < 2 && !text; attempt += 1) {
      const generated = await this.ai.generate(facts as unknown as Record<string, unknown>);
      if (!generated) break;
      const check = validateAlertText(generated, facts);
      if (check.ok) text = check.text;
      else this.logger.warn(`Texto de aviso de ${p.code} rechazado: ${check.violations.join(', ')}`);
    }
    const aiGenerated = !!text;
    text ??= validateAlertText(fallbackAlertText(facts), facts).text;
    await this.prisma.property.update({ where: { id: p.id }, data: { alertMessageText: text, alertMessageHash: hash } });
    return { text, aiGenerated, facts };
  }

  private async settings() {
    const s = await this.prisma.leadCaptureSettings.findFirst();
    return {
      alertsAuto: s?.alertsAuto ?? false,
      sendHours: (s?.alertsSendHours as WeeklySchedule | null) ?? null,
      nonWorkingDays: (s?.nonWorkingDays ?? []).map((d) => d.toISOString().slice(0, 10)),
      templateName: s?.alertsTemplateName || 'nueva_propiedad_interes',
    };
  }

  /** Clientes con match para la propiedad, con su exclusión (si la hay). */
  async candidates(propertyId: string): Promise<Candidate[]> {
    const [matches, alerted, settings] = await Promise.all([
      this.prisma.propertyMatch.findMany({
        where: { propertyId },
        include: { client: { select: { id: true, firstName: true, lastName: true, phone: true, alertsPreference: true, contactPreferences: true } } },
        orderBy: { score: 'desc' },
      }),
      this.prisma.propertyAlert.findMany({ where: { propertyId, status: { in: ACTIVE } }, select: { clientId: true } }),
      this.settings(),
    ]);
    const already = new Set(alerted.map((a) => a.clientId));
    const now = new Date();
    const base = nextAllowedSlot(now, settings);
    const out: Candidate[] = [];
    for (const m of matches) {
      const phone = toE164(m.client.phone);
      const prefs = (m.client.contactPreferences as ContactPreferences | null) ?? null;
      let excludedReason: ExclusionReason | null = null;
      if (m.client.alertsPreference === AlertsPreference.OPTED_OUT) excludedReason = 'opted_out';
      else if (!phone) excludedReason = 'sin_telefono';
      else if (await this.guard.isBlacklisted(phone)) excludedReason = 'blacklist';
      else if (already.has(m.clientId)) excludedReason = 'ya_avisado';
      const own = prefs ? nextAllowedSlot(base, { ...settings, prefs }) : base;
      out.push({
        clientId: m.clientId,
        name: `${m.client.firstName} ${m.client.lastName}`.trim(),
        phoneMasked: maskPhone(phone),
        level: m.level,
        score: m.score,
        explanation: m.explanation,
        preference: m.client.alertsPreference,
        excludedReason,
        restrictedUntil: own.getTime() > base.getTime() ? own.toISOString() : null,
        prefs,
        phone,
      });
    }
    return out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.score - a.score);
  }

  async preview(propertyId: string) {
    const p = await this.loadProperty(propertyId);
    this.assertPublishable(p);
    const [msg, candidates, settings, imageUrl, lastBatch] = await Promise.all([
      this.message(p),
      this.candidates(propertyId),
      this.settings(),
      this.imageUrl(p),
      this.prisma.propertyAlertBatch.findFirst({ where: { propertyId }, orderBy: { createdAt: 'desc' }, include: { sentBy: { select: { firstName: true, lastName: true } } } }),
    ]);
    const firstAlto = candidates.find((c) => c.level === MatchLevel.ALTO && !c.excludedReason) ?? candidates.find((c) => !c.excludedReason);
    const now = new Date();
    const firstAt = nextAllowedSlot(now, settings);
    const strip = ({ prefs: _p, phone: _ph, ...c }: Candidate) => c;
    const eligible = candidates.filter((c) => !c.excludedReason);
    return {
      property: { id: p.id, code: p.code, address: p.address },
      message: {
        text: msg.text,
        aiGenerated: msg.aiGenerated,
        imageUrl,
        buttons: ALERT_BUTTONS,
        templateName: settings.templateName,
        previewFor: firstAlto?.name.split(' ')[0] ?? null,
        preview: renderAlertPreview(firstAlto?.name.split(' ')[0] ?? null, msg.text),
      },
      groups: {
        ALTO: eligible.filter((c) => c.level === MatchLevel.ALTO).map(strip),
        MEDIO: eligible.filter((c) => c.level === MatchLevel.MEDIO).map(strip),
        BAJO: eligible.filter((c) => c.level === MatchLevel.BAJO).map(strip),
      },
      excluded: candidates.filter((c) => c.excludedReason).map(strip),
      schedule: {
        immediate: firstAt.getTime() - now.getTime() < 60_000,
        firstAt: firstAt.toISOString(),
      },
      lastBatch,
    };
  }

  async regenerate(propertyId: string) {
    const p = await this.loadProperty(propertyId);
    const msg = await this.message(p, true);
    return { text: msg.text, aiGenerated: msg.aiGenerated, preview: renderAlertPreview(null, msg.text) };
  }

  // ── Envío (manual o automático) ─────────────────────────────────────────────────────

  async send(
    propertyId: string,
    input: { messageText: string; clientIds: string[] },
    userId: string | null,
    trigger: AlertTrigger,
  ) {
    const lockKey = `bre:alerts-lock:${propertyId}`;
    const locked = await this.redis.set(lockKey, '1', 'EX', 60, 'NX').catch(() => 'OK');
    if (locked !== 'OK') throw new ConflictException('Ya se está enviando un aviso de esta propiedad.');
    try {
      const p = await this.loadProperty(propertyId);
      this.assertPublishable(p);
      const msg = await this.message(p);
      const check = validateAlertText(input.messageText, msg.facts);
      if (!check.ok) {
        throw new BadRequestException(
          `El mensaje no se puede enviar: ${check.violations.map((v) => v.replace(/_/g, ' ')).join(', ')}. Solo puede usar datos de la ficha y no puede tener enlaces.`,
        );
      }
      const settings = await this.settings();
      const selected = new Set(input.clientIds);
      const candidates = (await this.candidates(propertyId)).filter((c) => selected.has(c.clientId));
      const eligible = candidates.filter((c) => !c.excludedReason);
      const excluded = candidates.filter((c) => c.excludedReason && c.excludedReason !== 'ya_avisado');
      if (!eligible.length) throw new BadRequestException('No hay destinatarios válidos para este aviso.');

      const edited = check.text !== msg.text;
      const batch = await this.prisma.propertyAlertBatch.create({
        data: {
          propertyId,
          trigger,
          sentById: userId,
          messageText: check.text,
          aiGenerated: msg.aiGenerated && !edited,
          editedById: edited ? userId : null,
          total: eligible.length,
          skipped: excluded.length,
        },
      });

      // Programación: respeta horario, feriados y restricciones de cada cliente, a ~50 por hora.
      let cursor = new Date();
      const schedule: { c: Candidate; at: Date }[] = [];
      for (const c of eligible) {
        const general = nextAllowedSlot(cursor, settings);
        const at = c.prefs ? nextAllowedSlot(general, { ...settings, prefs: c.prefs }) : general;
        schedule.push({ c, at });
        if (at.getTime() === general.getTime()) cursor = new Date(general.getTime() + SPACING_MS);
      }

      for (const { c, at } of schedule) {
        const alert = await this.prisma.propertyAlert.upsert({
          where: { propertyId_clientId: { propertyId, clientId: c.clientId } },
          create: {
            propertyId, clientId: c.clientId, batchId: batch.id, matchLevel: c.level, matchScore: c.score,
            trigger, status: PropertyAlertStatus.SCHEDULED, scheduledAt: at, templateName: settings.templateName,
          },
          update: {
            batchId: batch.id, matchLevel: c.level, matchScore: c.score, trigger, status: PropertyAlertStatus.SCHEDULED,
            scheduledAt: at, templateName: settings.templateName, skipReason: null, errorReason: null, sentAt: null,
            deliveredAt: null, readAt: null, repliedAt: null, messageExternalId: null,
          },
        });
        await this.enqueue(alert.id, at);
      }
      for (const c of excluded) {
        await this.prisma.propertyAlert.upsert({
          where: { propertyId_clientId: { propertyId, clientId: c.clientId } },
          create: { propertyId, clientId: c.clientId, batchId: batch.id, matchLevel: c.level, matchScore: c.score, trigger, status: PropertyAlertStatus.SKIPPED, skipReason: c.excludedReason },
          update: { batchId: batch.id, status: PropertyAlertStatus.SKIPPED, skipReason: c.excludedReason },
        });
      }

      const firstAt = schedule.reduce((min, s) => (s.at < min ? s.at : min), schedule[0].at);
      const later = schedule.filter((s) => s.at.getTime() - Date.now() > 60_000).length;
      await this.prisma.propertyAlertBatch.update({ where: { id: batch.id }, data: { scheduledFor: firstAt } });
      if (trigger === AlertTrigger.AUTO_PUBLISH) {
        await this.prisma.property.update({ where: { id: propertyId }, data: { alertsAutoSentAt: new Date() } });
      }
      return {
        batchId: batch.id,
        total: eligible.length,
        skipped: excluded.length,
        immediate: firstAt.getTime() - Date.now() < 60_000,
        firstAt: firstAt.toISOString(),
        scheduledLater: later,
      };
    } finally {
      await this.redis.del(lockKey).catch(() => undefined);
    }
  }

  private async enqueue(alertId: string, at: Date, suffix = '') {
    if (!this.queue) return;
    const delay = Math.max(0, at.getTime() - Date.now());
    await this.queue
      .add('send', { alertId }, { jobId: `${alertId}${suffix}`, delay })
      .catch((error) => this.logger.warn(`No se pudo encolar el aviso ${alertId}: ${error instanceof Error ? error.message : error}`));
  }

  /** Aviso automático: Público ✓ + "aviso automático" activo + aún no enviado en esta publicación. */
  async onPropertyRecomputed(propertyId: string): Promise<void> {
    try {
      const settings = await this.settings();
      if (!settings.alertsAuto) return;
      const p = await this.prisma.property.findUnique({ where: { id: propertyId }, select: PROPERTY_SELECT });
      if (!p || p.deletedAt || !p.isPublic || p.status !== PropertyStatus.Nuevo || p.alertsAutoSentAt) return;
      const altos = (await this.candidates(propertyId)).filter((c) => c.level === MatchLevel.ALTO && !c.excludedReason);
      if (!altos.length) return;
      const msg = await this.message(p);
      await this.send(propertyId, { messageText: msg.text, clientIds: altos.map((c) => c.clientId) }, null, AlertTrigger.AUTO_PUBLISH);
    } catch (error) {
      this.logger.warn(`Aviso automático de ${propertyId} no enviado: ${error instanceof Error ? error.message : error}`);
    }
  }

  // ── Proceso de envío de cada aviso ───────────────────────────────────────────────────

  private async process(job: Job<{ alertId: string }>): Promise<void> {
    const alert = await this.prisma.propertyAlert.findUnique({
      where: { id: job.data.alertId },
      include: {
        batch: true,
        client: { select: { firstName: true, phone: true, alertsPreference: true, contactPreferences: true } },
      },
    });
    if (!alert || (alert.status !== PropertyAlertStatus.SCHEDULED && alert.status !== PropertyAlertStatus.QUEUED)) return;
    if (alert.batch?.cancelledAt) {
      await this.prisma.propertyAlert.update({ where: { id: alert.id }, data: { status: PropertyAlertStatus.CANCELLED } });
      return this.finalize(alert.batchId);
    }

    const p = await this.prisma.property.findUnique({ where: { id: alert.propertyId }, select: PROPERTY_SELECT });
    const phone = toE164(alert.client.phone);
    const skip = (reason: string) =>
      this.prisma.propertyAlert
        .update({ where: { id: alert.id }, data: { status: PropertyAlertStatus.SKIPPED, skipReason: reason } })
        .then(() => this.bump(alert.batchId, 'skipped'));
    if (!p || p.deletedAt || !p.isPublic || p.status === PropertyStatus.Vendido) return skip('propiedad_no_publica');
    if (alert.client.alertsPreference === AlertsPreference.OPTED_OUT) return skip('opted_out');
    if (!phone) return skip('sin_telefono');
    if (await this.guard.isBlacklisted(phone)) return skip('blacklist');

    // Revalida el horario (por si el job se demoró) y la calidad del número.
    const settings = await this.settings();
    const slot = nextAllowedSlot(new Date(), { ...settings, prefs: alert.client.contactPreferences as ContactPreferences | null });
    if (slot.getTime() - Date.now() > 60_000) {
      await this.prisma.propertyAlert.update({ where: { id: alert.id }, data: { scheduledAt: slot } });
      return this.enqueue(alert.id, slot, `-r${Date.now()}`);
    }
    if (await this.qualityIsPoor()) {
      const retryAt = new Date(Date.now() + 6 * 3600_000);
      await this.prisma.propertyAlert.update({ where: { id: alert.id }, data: { scheduledAt: retryAt } });
      await this.warnQualityOnce();
      return this.enqueue(alert.id, retryAt, `-q${Date.now()}`);
    }

    await this.prisma.propertyAlert.update({ where: { id: alert.id }, data: { status: PropertyAlertStatus.QUEUED } });
    const result = await this.n8n.call<{ ok?: boolean; messageId?: string; error?: string }>(
      'bre-45-aviso-nueva-propiedad',
      {
        alertId: alert.id,
        to: phone.replace(/\D/g, ''),
        firstName: (alert.client.firstName || '').split(' ')[0] || 'cliente',
        content: alert.batch?.messageText ?? p.alertMessageText ?? '',
        imageUrl: await this.imageUrl(p),
        templateName: alert.templateName ?? settings.templateName,
        language: 'es',
        propertyCode: p.code,
      },
      30_000,
    );
    const ok = result.ok && result.data?.ok === true;
    await this.prisma.propertyAlert.update({
      where: { id: alert.id },
      data: ok
        ? { status: PropertyAlertStatus.SENT, sentAt: new Date(), messageExternalId: result.data?.messageId ?? null }
        : { status: PropertyAlertStatus.FAILED, errorReason: String(result.data?.error ?? result.error ?? 'Sin respuesta de n8n').slice(0, 500) },
    });
    await this.bump(alert.batchId, ok ? 'sent' : 'failed');
  }

  private async bump(batchId: string | null, field: 'sent' | 'failed' | 'skipped') {
    if (!batchId) return;
    await this.prisma.propertyAlertBatch.update({ where: { id: batchId }, data: { [field]: { increment: 1 } } });
    await this.finalize(batchId);
  }

  /** Cierra el lote cuando no le quedan avisos pendientes y avisa a quien lo envió. */
  private async finalize(batchId: string | null) {
    if (!batchId) return;
    const pending = await this.prisma.propertyAlert.count({
      where: { batchId, status: { in: [PropertyAlertStatus.SCHEDULED, PropertyAlertStatus.QUEUED] } },
    });
    if (pending) return;
    const batch = await this.prisma.propertyAlertBatch.findUnique({ where: { id: batchId }, include: { property: { select: { code: true } } } });
    if (!batch || batch.finishedAt) return;
    await this.prisma.propertyAlertBatch.update({ where: { id: batchId }, data: { finishedAt: new Date() } });
    const recipients = batch.sentById
      ? [batch.sentById]
      : (await this.prisma.user.findMany({ where: { type: UserType.ADMIN, isActive: true }, select: { id: true } })).map((u) => u.id);
    for (const userId of recipients) {
      await this.notifications
        .createForUser({
          userId,
          title: 'Aviso de propiedad enviado',
          message: `Se envió el aviso de ${batch.property.code} a ${batch.sent} cliente(s)${batch.failed ? ` · ${batch.failed} fallido(s)` : ''}.`,
          path: `/admin/propiedades/ver/${batch.propertyId}`,
          actionType: NotificationActionType.NAVIGATE,
          entityType: 'property_alert_batch',
          entityId: batch.id,
        })
        .catch(() => undefined);
    }
  }

  private async qualityIsPoor(): Promise<boolean> {
    const st = await this.prisma.integrationStatus.findUnique({ where: { source: 'META' } });
    const q = String((st?.meta as Record<string, unknown> | null)?.whatsappQuality ?? '').toUpperCase();
    return POOR_QUALITY.includes(q);
  }

  private async warnQualityOnce() {
    const first = await this.redis.set('bre:alerts-quality-warned', '1', 'EX', 6 * 3600, 'NX').catch(() => null);
    if (first !== 'OK') return;
    const admins = await this.prisma.user.findMany({ where: { type: UserType.ADMIN, isActive: true }, select: { id: true } });
    for (const a of admins) {
      await this.notifications
        .createForUser({
          userId: a.id,
          title: 'Avisos de propiedades en pausa',
          message: 'Meta bajó la calidad del número de WhatsApp de la empresa. Los avisos se reintentarán en 6 horas.',
          path: '/admin/configuracion?tab=integrations',
          actionType: NotificationActionType.NAVIGATE,
        })
        .catch(() => undefined);
    }
  }

  /** Recupera avisos programados vencidos (p. ej. si Redis se reinició y perdió los jobs). */
  @Cron('*/5 * * * *')
  async recover(): Promise<void> {
    if (!this.queue) return;
    const due = await this.prisma.propertyAlert.findMany({
      where: { status: PropertyAlertStatus.SCHEDULED, scheduledAt: { lte: new Date(Date.now() - 2 * 60_000) } },
      select: { id: true },
      take: 200,
    });
    for (const a of due) {
      const job = await this.queue.getJob(a.id);
      if (!job) await this.enqueue(a.id, new Date(), `-rec${Date.now()}`);
    }
  }

  // ── Historial ───────────────────────────────────────────────────────────────────────

  listBatches(propertyId: string) {
    return this.prisma.propertyAlertBatch.findMany({
      where: { propertyId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { sentBy: { select: { firstName: true, lastName: true } } },
    });
  }

  async batchDetail(propertyId: string, batchId: string) {
    const batch = await this.prisma.propertyAlertBatch.findFirst({
      where: { id: batchId, propertyId },
      include: {
        sentBy: { select: { firstName: true, lastName: true } },
        alerts: {
          orderBy: [{ matchLevel: 'asc' }, { matchScore: 'desc' }],
          include: { client: { select: { id: true, firstName: true, lastName: true, phone: true } } },
        },
      },
    });
    if (!batch) throw new NotFoundException('Envío no encontrado');
    const p = await this.loadProperty(propertyId);
    return {
      ...batch,
      imageUrl: await this.imageUrl(p),
      buttons: ALERT_BUTTONS,
      preview: renderAlertPreview(batch.alerts[0]?.client.firstName?.split(' ')[0] ?? null, batch.messageText),
      alerts: batch.alerts.map((a) => ({
        ...a,
        client: { id: a.client.id, name: `${a.client.firstName} ${a.client.lastName}`.trim(), phoneMasked: maskPhone(toE164(a.client.phone)) },
      })),
    };
  }

  async cancelBatch(propertyId: string, batchId: string) {
    const batch = await this.prisma.propertyAlertBatch.findFirst({ where: { id: batchId, propertyId } });
    if (!batch) throw new NotFoundException('Envío no encontrado');
    const { count } = await this.prisma.propertyAlert.updateMany({
      where: { batchId, status: PropertyAlertStatus.SCHEDULED },
      data: { status: PropertyAlertStatus.CANCELLED },
    });
    await this.prisma.propertyAlertBatch.update({ where: { id: batchId }, data: { cancelledAt: new Date() } });
    await this.finalize(batchId);
    return { cancelled: count };
  }
}
