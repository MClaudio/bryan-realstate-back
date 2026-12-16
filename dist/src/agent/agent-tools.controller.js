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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentToolsController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const internal_auth_guard_1 = require("../internal/internal-auth.guard");
const capture_core_service_1 = require("../lead-capture/capture-core.service");
const agent_tools_service_1 = require("./agent-tools.service");
const agent_calendar_service_1 = require("./agent-calendar.service");
const conversation_token_guard_1 = require("./conversation-token.guard");
const fallback_message_1 = require("./fallback-message");
const reply_audit_service_1 = require("./reply-audit.service");
const agent_tools_dto_1 = require("./dto/agent-tools.dto");
const blockReasonKey = (cid) => `bre:agent-block-reason:${cid}`;
let AgentToolsController = class AgentToolsController {
    tools;
    calendar;
    prisma;
    core;
    redis;
    replyAudit;
    constructor(tools, calendar, prisma, core, redis, replyAudit) {
        this.tools = tools;
        this.calendar = calendar;
        this.prisma = prisma;
        this.core = core;
        this.redis = redis;
        this.replyAudit = replyAudit;
    }
    search(req, dto) {
        return this.tools.searchProperties(dto, req.conversation);
    }
    detail(req, dto) {
        return this.tools.propertyDetail(dto.codigo, req.conversation);
    }
    company(dto) {
        return this.tools.companyInfo(dto.tema);
    }
    leadData(req, dto) {
        return this.tools.saveLeadData(req.conversation, dto);
    }
    bookingCheck(req, _dto) {
        return this.tools.bookingCheck(req.conversation);
    }
    appointment(req, dto) {
        return this.tools.registerAppointment(req.conversation, dto);
    }
    availability(req, dto) {
        return this.calendar.availability(req.conversation, dto.dia);
    }
    bookAppointment(req, dto) {
        return this.calendar.book(req.conversation, {
            inicio: dto.inicio,
            codigo: dto.codigo,
        });
    }
    async handoff(req, dto) {
        const key = blockReasonKey(req.conversation.cid);
        const raw = await this.redis.get(key).catch(() => null);
        let detail = null;
        if (raw) {
            await this.redis.del(key).catch(() => undefined);
            try {
                detail = JSON.parse(raw);
            }
            catch {
                detail = null;
            }
        }
        return this.tools.handoff(req.conversation, dto.motivo, detail ?? undefined);
    }
    subscribe(req, dto) {
        return this.tools.setAlertsPreference(req.conversation, {
            preference: 'REQUESTED',
            evidenceMessageId: dto.evidenceMessageId,
            criteria: dto.criterio,
        });
    }
    unsubscribe(req, dto) {
        return this.tools.setAlertsPreference(req.conversation, {
            preference: 'OPTED_OUT',
            evidenceMessageId: dto.evidenceMessageId,
        });
    }
    async validate(req, dto) {
        const { lid, cid } = req.conversation;
        const settings = await this.prisma.leadCaptureSettings.findFirst();
        const result = await this.replyAudit.audit(req.conversation, {
            reply: dto.reply,
            intent: dto.intent,
            facts: dto.facts,
        });
        const streakKey = `bre:agent-blocks:${cid}`;
        let blockedStreak = 0;
        if (result.status === 'BLOCKED') {
            blockedStreak = await this.redis.incr(streakKey).catch(() => 1);
            await this.redis.expire(streakKey, 3600).catch(() => undefined);
            await this.redis
                .set(blockReasonKey(cid), JSON.stringify({
                reason: result.escalationReason,
                reply: result.sensitive ? null : result.originalReply.slice(0, 600),
            }), 'EX', 900)
                .catch(() => undefined);
        }
        else {
            await this.redis.del(streakKey).catch(() => undefined);
        }
        const handoffText = result.handoffReply ?? (0, fallback_message_1.fallbackText)(settings?.guideMessages);
        await this.prisma.aiReplyAudit.create({
            data: {
                conversationId: cid,
                leadId: lid,
                toolsUsed: dto.toolsUsed ?? undefined,
                validation: result.status === 'BLOCKED'
                    ? client_1.AiReplyValidation.BLOCKED
                    : result.status === 'CORRECTED'
                        ? client_1.AiReplyValidation.CORRECTED
                        : client_1.AiReplyValidation.OK,
                violations: result.violations,
                fallbackUsed: result.status === 'BLOCKED',
                model: dto.model ?? null,
                latencyMs: dto.latencyMs ?? null,
                originalReply: result.sensitive
                    ? '[no se guarda: contenía datos sensibles]'
                    : result.originalReply.slice(0, 8000),
                finalReply: result.status === 'BLOCKED'
                    ? handoffText
                    : (result.finalReply?.slice(0, 8000) ?? null),
                auditor: {
                    ...(result.auditor ?? {}),
                    fallbackRules: result.usedFallbackRules,
                    ...(result.status === 'BLOCKED'
                        ? {
                            escalated: true,
                            escalationReason: result.escalationReason,
                            handoffByAi: !!result.handoffReply,
                        }
                        : {}),
                },
            },
        });
        return {
            status: result.status,
            messages: result.status === 'BLOCKED' ? [handoffText] : result.messages,
            violations: result.violations,
            blockedStreak,
            escalate: result.status === 'BLOCKED',
        };
    }
    async sent(req, dto) {
        const { cid, lid } = req.conversation;
        const now = new Date();
        let i = 0;
        for (const text of dto.texts) {
            const cwId = dto.chatwootMessageIds?.[i];
            await this.core.addMessage({
                conversationId: cid,
                externalId: cwId ? `cw:${cwId}` : `bot:${cid}:${now.getTime()}:${i}`,
                direction: client_1.MessageDirection.OUT,
                senderType: client_1.MessageSender.BOT,
                content: text,
                sentAt: new Date(now.getTime() + i),
            });
            i += 1;
        }
        const lead = await this.prisma.lead.findUnique({
            where: { id: lid },
            select: { firstResponseAt: true },
        });
        if (lead && !lead.firstResponseAt) {
            await this.prisma.lead.update({
                where: { id: lid },
                data: { firstResponseAt: now },
            });
        }
        return { ok: true };
    }
};
exports.AgentToolsController = AgentToolsController;
__decorate([
    (0, common_1.Post)('properties/search'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_a = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _a : Object, agent_tools_dto_1.SearchPropertiesDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "search", null);
__decorate([
    (0, common_1.Post)('properties/detail'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_b = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _b : Object, agent_tools_dto_1.PropertyDetailDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "detail", null);
__decorate([
    (0, common_1.Post)('company/info'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [agent_tools_dto_1.CompanyInfoDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "company", null);
__decorate([
    (0, common_1.Post)('lead/data'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_c = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _c : Object, agent_tools_dto_1.SaveLeadDataDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "leadData", null);
__decorate([
    (0, common_1.Post)('lead/booking-check'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_d = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _d : Object, agent_tools_dto_1.AgentBaseDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "bookingCheck", null);
__decorate([
    (0, common_1.Post)('appointments'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_e = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _e : Object, agent_tools_dto_1.RegisterAppointmentDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "appointment", null);
__decorate([
    (0, common_1.Post)('calendar/availability'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_f = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _f : Object, agent_tools_dto_1.AvailabilityDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "availability", null);
__decorate([
    (0, common_1.Post)('calendar/book'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_g = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _g : Object, agent_tools_dto_1.BookAppointmentDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "bookAppointment", null);
__decorate([
    (0, common_1.Post)('handoff'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_h = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _h : Object, agent_tools_dto_1.HandoffDto]),
    __metadata("design:returntype", Promise)
], AgentToolsController.prototype, "handoff", null);
__decorate([
    (0, common_1.Post)('alerts/subscribe'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_j = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _j : Object, agent_tools_dto_1.AlertsPreferenceDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "subscribe", null);
__decorate([
    (0, common_1.Post)('alerts/unsubscribe'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_k = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _k : Object, agent_tools_dto_1.AlertsPreferenceDto]),
    __metadata("design:returntype", void 0)
], AgentToolsController.prototype, "unsubscribe", null);
__decorate([
    (0, common_1.Post)('reply/validate'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_l = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _l : Object, agent_tools_dto_1.ValidateReplyDto]),
    __metadata("design:returntype", Promise)
], AgentToolsController.prototype, "validate", null);
__decorate([
    (0, common_1.Post)('reply/sent'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_m = typeof common_1.Req !== "undefined" && common_1.Req) === "function" ? _m : Object, agent_tools_dto_1.ReplySentDto]),
    __metadata("design:returntype", Promise)
], AgentToolsController.prototype, "sent", null);
exports.AgentToolsController = AgentToolsController = __decorate([
    (0, common_1.Controller)('internal/agent'),
    (0, common_1.UseGuards)(internal_auth_guard_1.InternalAuthGuard, conversation_token_guard_1.ConversationTokenGuard),
    __param(4, (0, common_1.Inject)(redis_module_1.REDIS_CLIENT)),
    __metadata("design:paramtypes", [agent_tools_service_1.AgentToolsService,
        agent_calendar_service_1.AgentCalendarService,
        prisma_service_1.PrismaService,
        capture_core_service_1.CaptureCoreService, Function, reply_audit_service_1.ReplyAuditService])
], AgentToolsController);
//# sourceMappingURL=agent-tools.controller.js.map