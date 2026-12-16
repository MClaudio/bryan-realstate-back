"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var RecommendationNotifierService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecommendationNotifierService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("../notifications/notifications.service");
let RecommendationNotifierService = RecommendationNotifierService_1 = class RecommendationNotifierService {
    prisma;
    notifications;
    logger = new common_1.Logger(RecommendationNotifierService_1.name);
    constructor(prisma, notifications) {
        this.prisma = prisma;
        this.notifications = notifications;
    }
    async notifyPropertyRecompute(propertyId, summary, trigger, userId) {
        const property = await this.prisma.property.findUnique({
            where: { id: propertyId },
            select: { code: true, advisorId: true },
        });
        if (!property)
            return;
        const recipient = trigger === 'manual' ? userId : property.advisorId;
        if (!recipient || (trigger !== 'manual' && summary.newAlto.length === 0))
            return;
        const alto = summary.newAlto.length;
        const message = trigger === 'manual'
            ? `Propiedad ${property.code}: ${summary.total} cliente(s) recomendados (${summary.created} nuevo(s), ${summary.deleted} quitado(s)).`
            : `Propiedad ${property.code}: ${alto} cliente(s) nuevo(s) que coinciden en todo (ALTO).`;
        await this.send(recipient, 'Recomendaciones actualizadas', message, propertyId, {
            trigger,
            summary,
        });
    }
    async notifySyncFinished(userId, summary) {
        if (!userId)
            return;
        try {
            await this.notifications.createForUser({
                userId,
                title: 'Sincronización de recomendaciones terminada',
                message: `Clientes leídos: ${summary.extracted} (${summary.byAi} con IA). ` +
                    `Propiedades recalculadas: ${summary.propertiesRecomputed}, clientes: ${summary.clientsRecomputed}. ` +
                    `Recomendaciones nuevas: ${summary.created}, quitadas: ${summary.deleted}.` +
                    (summary.errors ? ` Errores: ${summary.errors} (ver logs).` : ''),
                path: '/admin/propiedades/gestion',
                actionType: client_1.NotificationActionType.NAVIGATE,
                payload: { kind: 'matches-sync', summary },
            });
        }
        catch (error) {
            this.logger.error(`No se pudo notificar el fin de la sincronización: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async notifyNewAltoForClient(clientId, propertyIds) {
        if (propertyIds.length === 0)
            return;
        const [client, properties] = await Promise.all([
            this.prisma.client.findUnique({
                where: { id: clientId },
                select: { firstName: true, lastName: true },
            }),
            this.prisma.property.findMany({
                where: { id: { in: propertyIds } },
                select: { id: true, code: true, advisorId: true },
            }),
        ]);
        const name = `${client?.firstName ?? ''} ${client?.lastName ?? ''}`.trim() ||
            'Un cliente';
        for (const property of properties) {
            await this.send(property.advisorId, 'Nuevo cliente recomendado (ALTO)', `${name} coincide en todo con la propiedad ${property.code}.`, property.id, { trigger: 'client', clientId });
        }
    }
    async send(userId, title, message, propertyId, payload) {
        try {
            await this.notifications.createForUser({
                userId,
                title,
                message,
                path: `/admin/propiedades/ver/${propertyId}`,
                actionType: client_1.NotificationActionType.NAVIGATE,
                entityType: 'property',
                entityId: propertyId,
                payload: { propertyId, kind: 'matches', ...payload },
            });
        }
        catch (error) {
            this.logger.error(`No se pudo notificar a ${userId} (propiedad ${propertyId}): ${error instanceof Error ? error.message : String(error)}`);
        }
    }
};
exports.RecommendationNotifierService = RecommendationNotifierService;
exports.RecommendationNotifierService = RecommendationNotifierService = RecommendationNotifierService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService])
], RecommendationNotifierService);
//# sourceMappingURL=recommendation-notifier.service.js.map