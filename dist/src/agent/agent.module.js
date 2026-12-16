"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentModule = void 0;
const common_1 = require("@nestjs/common");
const files_module_1 = require("../files/files.module");
const internal_module_1 = require("../internal/internal.module");
const lead_capture_module_1 = require("../lead-capture/lead-capture.module");
const recommendations_module_1 = require("../recommendations/recommendations.module");
const agent_dispatch_service_1 = require("./agent-dispatch.service");
const agent_tools_controller_1 = require("./agent-tools.controller");
const agent_tools_service_1 = require("./agent-tools.service");
const agent_calendar_service_1 = require("./agent-calendar.service");
const google_calendar_module_1 = require("../google-calendar/google-calendar.module");
const outreach_module_1 = require("../outreach/outreach.module");
const conversation_token_guard_1 = require("./conversation-token.guard");
const agent_settings_controller_1 = require("./agent-settings.controller");
const ai_module_1 = require("../ai/ai.module");
const reply_audit_service_1 = require("./reply-audit.service");
let AgentModule = class AgentModule {
};
exports.AgentModule = AgentModule;
exports.AgentModule = AgentModule = __decorate([
    (0, common_1.Module)({
        imports: [
            internal_module_1.InternalModule,
            lead_capture_module_1.LeadCaptureModule,
            files_module_1.FilesModule,
            recommendations_module_1.RecommendationsModule,
            google_calendar_module_1.GoogleCalendarModule,
            outreach_module_1.OutreachModule,
            ai_module_1.AiModule,
        ],
        controllers: [agent_tools_controller_1.AgentToolsController, agent_settings_controller_1.AgentSettingsController],
        providers: [
            agent_tools_service_1.AgentToolsService,
            agent_calendar_service_1.AgentCalendarService,
            agent_dispatch_service_1.AgentDispatchService,
            conversation_token_guard_1.ConversationTokenGuard,
            reply_audit_service_1.ReplyAuditService,
        ],
    })
], AgentModule);
//# sourceMappingURL=agent.module.js.map