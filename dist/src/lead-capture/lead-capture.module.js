"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeadCaptureModule = void 0;
const common_1 = require("@nestjs/common");
const internal_module_1 = require("../internal/internal.module");
const notifications_module_1 = require("../notifications/notifications.module");
const alert_replies_service_1 = require("./alert-replies.service");
const capture_core_service_1 = require("./capture-core.service");
const chatwoot_processor_1 = require("./chatwoot.processor");
const comment_processor_1 = require("./comment.processor");
const client_flow_service_1 = require("./client-flow.service");
const contact_guard_service_1 = require("./contact-guard.service");
const evolution_api_service_1 = require("./evolution-api.service");
const evolution_processor_1 = require("./evolution.processor");
const keyword_matcher_service_1 = require("./keyword-matcher.service");
const lead_capture_internal_controller_1 = require("./lead-capture-internal.controller");
const outreach_replies_service_1 = require("./outreach-replies.service");
const whatsapp_lines_controller_1 = require("./whatsapp-lines.controller");
const whatsapp_lines_service_1 = require("./whatsapp-lines.service");
let LeadCaptureModule = class LeadCaptureModule {
};
exports.LeadCaptureModule = LeadCaptureModule;
exports.LeadCaptureModule = LeadCaptureModule = __decorate([
    (0, common_1.Module)({
        imports: [internal_module_1.InternalModule, notifications_module_1.NotificationsModule],
        controllers: [lead_capture_internal_controller_1.LeadCaptureInternalController, whatsapp_lines_controller_1.WhatsappLinesController],
        providers: [
            whatsapp_lines_service_1.WhatsappLinesService,
            evolution_api_service_1.EvolutionApiService,
            contact_guard_service_1.ContactGuardService,
            capture_core_service_1.CaptureCoreService,
            keyword_matcher_service_1.KeywordMatcherService,
            client_flow_service_1.ClientFlowService,
            evolution_processor_1.EvolutionProcessor,
            chatwoot_processor_1.ChatwootProcessor,
            alert_replies_service_1.AlertRepliesService,
            outreach_replies_service_1.OutreachRepliesService,
            comment_processor_1.CommentProcessor,
        ],
        exports: [
            whatsapp_lines_service_1.WhatsappLinesService,
            evolution_api_service_1.EvolutionApiService,
            contact_guard_service_1.ContactGuardService,
            capture_core_service_1.CaptureCoreService,
            keyword_matcher_service_1.KeywordMatcherService,
            client_flow_service_1.ClientFlowService,
        ],
    })
], LeadCaptureModule);
//# sourceMappingURL=lead-capture.module.js.map