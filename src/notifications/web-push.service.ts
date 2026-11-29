import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';

export interface PushPayload {
  title: string;
  body: string;
  /** Ruta de la plataforma que se abre al tocar la notificación (/admin/leads/…). */
  url?: string | null;
  /** Mismo tag = reemplaza la notificación anterior en vez de apilarla. */
  tag?: string;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/**
 * Notificaciones del navegador aunque la plataforma esté cerrada (Web Push con VAPID).
 * Claves en el .env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:…). Se generan una vez con
 * `npx web-push generate-vapid-keys`. Sin claves, el push queda desactivado y lo demás sigue funcionando.
 */
@Injectable()
export class WebPushService {
  private readonly logger = new Logger(WebPushService.name);
  private ready: boolean | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  get publicKey(): string | null {
    return String(this.config.get<string>('VAPID_PUBLIC_KEY') ?? '').trim() || null;
  }

  /** Configura web-push una sola vez; avisa una vez en el log si faltan las claves. */
  get enabled(): boolean {
    if (this.ready !== null) return this.ready;
    const publicKey = this.publicKey;
    const privateKey = String(this.config.get<string>('VAPID_PRIVATE_KEY') ?? '').trim();
    const subject = String(this.config.get<string>('VAPID_SUBJECT') ?? '').trim() || 'mailto:soporte@ecuadev.com';
    if (!publicKey || !privateKey) {
      this.logger.warn('Web Push desactivado: faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en el .env del backend.');
      this.ready = false;
      return false;
    }
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.ready = true;
    } catch (error) {
      this.logger.error(`Web Push desactivado: claves VAPID inválidas (${(error as Error).message}).`);
      this.ready = false;
    }
    return this.ready;
  }

  async subscribe(userId: string, input: PushSubscriptionInput, userAgent?: string | null) {
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: { userId, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth, userAgent: userAgent ?? null },
      update: { userId, p256dh: input.keys.p256dh, auth: input.keys.auth, userAgent: userAgent ?? null },
    });
    return { subscribed: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    const { count } = await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
    return { removed: count };
  }

  /** Envía a todos los dispositivos del usuario. Nunca lanza: un fallo de push no corta la notificación. */
  async sendToUser(userId: string, payload: PushPayload): Promise<{ sent: number; removed: number }> {
    if (!this.enabled) return { sent: 0, removed: 0 };
    const subs = await this.prisma.pushSubscription.findMany({ where: { userId } });
    let sent = 0;
    let removed = 0;
    const body = JSON.stringify(payload);
    for (const sub of subs) {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, body, {
          TTL: 24 * 3600,
          urgency: 'high',
        });
        sent++;
        await this.prisma.pushSubscription.update({ where: { id: sub.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // El navegador ya no tiene esa suscripción (desinstalado, permiso quitado…).
          await this.prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
          removed++;
        } else {
          this.logger.warn(`Push a ${userId} falló (${status ?? 'sin código'}): ${(error as Error).message}`);
        }
      }
    }
    return { sent, removed };
  }
}
