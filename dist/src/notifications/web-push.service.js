"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var WebPushService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebPushService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const webpush = __importStar(require("web-push"));
const prisma_service_1 = require("../prisma/prisma.service");
let WebPushService = WebPushService_1 = class WebPushService {
    prisma;
    config;
    logger = new common_1.Logger(WebPushService_1.name);
    ready = null;
    constructor(prisma, config) {
        this.prisma = prisma;
        this.config = config;
    }
    get publicKey() {
        return String(this.config.get('VAPID_PUBLIC_KEY') ?? '').trim() || null;
    }
    get enabled() {
        if (this.ready !== null)
            return this.ready;
        const publicKey = this.publicKey;
        const privateKey = String(this.config.get('VAPID_PRIVATE_KEY') ?? '').trim();
        const subject = String(this.config.get('VAPID_SUBJECT') ?? '').trim() || 'mailto:soporte@ecuadev.com';
        if (!publicKey || !privateKey) {
            this.logger.warn('Web Push desactivado: faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en el .env del backend.');
            this.ready = false;
            return false;
        }
        try {
            webpush.setVapidDetails(subject, publicKey, privateKey);
            this.ready = true;
        }
        catch (error) {
            this.logger.error(`Web Push desactivado: claves VAPID inválidas (${error.message}).`);
            this.ready = false;
        }
        return this.ready;
    }
    async subscribe(userId, input, userAgent) {
        await this.prisma.pushSubscription.upsert({
            where: { endpoint: input.endpoint },
            create: { userId, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth, userAgent: userAgent ?? null },
            update: { userId, p256dh: input.keys.p256dh, auth: input.keys.auth, userAgent: userAgent ?? null },
        });
        return { subscribed: true };
    }
    async unsubscribe(userId, endpoint) {
        const { count } = await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
        return { removed: count };
    }
    async sendToUser(userId, payload) {
        if (!this.enabled)
            return { sent: 0, removed: 0 };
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
            }
            catch (error) {
                const status = error.statusCode;
                if (status === 404 || status === 410) {
                    await this.prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
                    removed++;
                }
                else {
                    this.logger.warn(`Push a ${userId} falló (${status ?? 'sin código'}): ${error.message}`);
                }
            }
        }
        return { sent, removed };
    }
};
exports.WebPushService = WebPushService;
exports.WebPushService = WebPushService = WebPushService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        config_1.ConfigService])
], WebPushService);
//# sourceMappingURL=web-push.service.js.map