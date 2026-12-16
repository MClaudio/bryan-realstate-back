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
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdateCompanyFaqDto = exports.CompanyFaqDto = exports.FAQ_TOPICS = exports.UpdateAgentSettingsDto = void 0;
const client_1 = require("@prisma/client");
const class_validator_1 = require("class-validator");
const TEMPLATE_NAME = /^[a-z0-9_]{1,80}$/;
class UpdateAgentSettingsDto {
    botEnabled;
    aiModel;
    companyWaNumber;
    adminNotifyPhone;
    visitHours;
    visitDurationMin;
    visitMarginMin;
    minNoticeHours;
    maxVisitsPerDay;
    nonWorkingDays;
    personaName;
    personaStyle;
    useTuDefault;
    maxEmojisPerMessage;
    defaultDmTemplate;
    publicReplyVariants;
    tiktokReplyVariants;
    guideMessages;
    styleExamples;
    privacyNoticeUrl;
    chatwootBaseUrl;
    chatwootAccountId;
    commentWindowDays;
    alertsAuto;
    alertsMinLevel;
    alertsSendHours;
    alertsTemplateName;
    remindersEnabled;
    reminder24h;
    reminder2h;
    reminderTemplateName;
    followupsEnabled;
    followupAfterDays;
    followupMax;
    followupTemplateName;
}
exports.UpdateAgentSettingsDto = UpdateAgentSettingsDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateAgentSettingsDto.prototype, "botEnabled", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^gpt-[a-z0-9.\-]+$/i, { message: 'Modelo de OpenAI inválido' }),
    __metadata("design:type", String)
], UpdateAgentSettingsDto.prototype, "aiModel", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.Matches)(/^\+?[0-9 ()-]{9,20}$/),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "companyWaNumber", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.Matches)(/^\+?[0-9 ()-]{9,20}$/),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "adminNotifyPhone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "visitHours", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(15),
    (0, class_validator_1.Max)(240),
    __metadata("design:type", Number)
], UpdateAgentSettingsDto.prototype, "visitDurationMin", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(240),
    __metadata("design:type", Number)
], UpdateAgentSettingsDto.prototype, "visitMarginMin", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(72),
    __metadata("design:type", Number)
], UpdateAgentSettingsDto.prototype, "minNoticeHours", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(30),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "maxVisitsPerDay", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(120),
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/, { each: true }),
    __metadata("design:type", Array)
], UpdateAgentSettingsDto.prototype, "nonWorkingDays", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 40),
    __metadata("design:type", String)
], UpdateAgentSettingsDto.prototype, "personaName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(600),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "personaStyle", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateAgentSettingsDto.prototype, "useTuDefault", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(2),
    __metadata("design:type", Number)
], UpdateAgentSettingsDto.prototype, "maxEmojisPerMessage", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "defaultDmTemplate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(10),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], UpdateAgentSettingsDto.prototype, "publicReplyVariants", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(10),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], UpdateAgentSettingsDto.prototype, "tiktokReplyVariants", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "guideMessages", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(60),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], UpdateAgentSettingsDto.prototype, "styleExamples", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsUrl)(),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "privacyNoticeUrl", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsUrl)({ require_tld: false }),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "chatwootBaseUrl", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "chatwootAccountId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(7),
    __metadata("design:type", Number)
], UpdateAgentSettingsDto.prototype, "commentWindowDays", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateAgentSettingsDto.prototype, "alertsAuto", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.MatchLevel),
    __metadata("design:type", String)
], UpdateAgentSettingsDto.prototype, "alertsMinLevel", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "alertsSendHours", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "alertsTemplateName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateAgentSettingsDto.prototype, "remindersEnabled", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateAgentSettingsDto.prototype, "reminder24h", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateAgentSettingsDto.prototype, "reminder2h", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.Matches)(TEMPLATE_NAME, { message: 'Nombre de plantilla inválido (minúsculas, números y _)' }),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "reminderTemplateName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateAgentSettingsDto.prototype, "followupsEnabled", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(30),
    __metadata("design:type", Number)
], UpdateAgentSettingsDto.prototype, "followupAfterDays", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(5),
    __metadata("design:type", Number)
], UpdateAgentSettingsDto.prototype, "followupMax", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.Matches)(TEMPLATE_NAME, { message: 'Nombre de plantilla inválido (minúsculas, números y _)' }),
    __metadata("design:type", Object)
], UpdateAgentSettingsDto.prototype, "followupTemplateName", void 0);
exports.FAQ_TOPICS = ['oficina', 'ubicacion', 'zonas', 'pagos', 'proceso_compra', 'visitas', 'otros'];
class CompanyFaqDto {
    topic;
    question;
    answer;
    isActive;
    sortOrder;
}
exports.CompanyFaqDto = CompanyFaqDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(new RegExp(`^(${exports.FAQ_TOPICS.join('|')})$`)),
    __metadata("design:type", String)
], CompanyFaqDto.prototype, "topic", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 300),
    __metadata("design:type", String)
], CompanyFaqDto.prototype, "question", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 2000),
    __metadata("design:type", String)
], CompanyFaqDto.prototype, "answer", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CompanyFaqDto.prototype, "isActive", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CompanyFaqDto.prototype, "sortOrder", void 0);
class UpdateCompanyFaqDto {
    topic;
    question;
    answer;
    isActive;
    sortOrder;
}
exports.UpdateCompanyFaqDto = UpdateCompanyFaqDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(new RegExp(`^(${exports.FAQ_TOPICS.join('|')})$`)),
    __metadata("design:type", String)
], UpdateCompanyFaqDto.prototype, "topic", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 300),
    __metadata("design:type", String)
], UpdateCompanyFaqDto.prototype, "question", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 2000),
    __metadata("design:type", String)
], UpdateCompanyFaqDto.prototype, "answer", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateCompanyFaqDto.prototype, "isActive", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateCompanyFaqDto.prototype, "sortOrder", void 0);
//# sourceMappingURL=agent-settings.dto.js.map