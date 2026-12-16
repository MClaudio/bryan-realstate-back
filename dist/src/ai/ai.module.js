"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const ai_config_1 = __importDefault(require("./ai.config"));
const contact_ai_parser_service_1 = require("./contact-ai-parser.service");
const property_description_ai_service_1 = require("./property-description-ai.service");
const client_criteria_ai_service_1 = require("./client-criteria-ai.service");
const openai_usage_service_1 = require("./openai-usage.service");
const property_alert_message_ai_service_1 = require("./property-alert-message-ai.service");
const ai_controller_1 = require("./ai.controller");
const reply_auditor_ai_service_1 = require("./reply-auditor-ai.service");
let AiModule = class AiModule {
};
exports.AiModule = AiModule;
exports.AiModule = AiModule = __decorate([
    (0, common_1.Module)({
        imports: [config_1.ConfigModule.forFeature(ai_config_1.default)],
        controllers: [ai_controller_1.AiController],
        providers: [
            contact_ai_parser_service_1.ContactAiParserService,
            property_description_ai_service_1.PropertyDescriptionAiService,
            client_criteria_ai_service_1.ClientCriteriaAiService,
            openai_usage_service_1.OpenAiUsageService,
            property_alert_message_ai_service_1.PropertyAlertMessageAiService,
            reply_auditor_ai_service_1.ReplyAuditorAiService,
        ],
        exports: [
            contact_ai_parser_service_1.ContactAiParserService,
            property_description_ai_service_1.PropertyDescriptionAiService,
            client_criteria_ai_service_1.ClientCriteriaAiService,
            property_alert_message_ai_service_1.PropertyAlertMessageAiService,
            reply_auditor_ai_service_1.ReplyAuditorAiService,
        ],
    })
], AiModule);
//# sourceMappingURL=ai.module.js.map