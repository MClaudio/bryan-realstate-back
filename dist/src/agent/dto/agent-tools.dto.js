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
exports.ReplySentDto = exports.ValidateReplyDto = exports.AlertsPreferenceDto = exports.BookAppointmentDto = exports.AvailabilityDto = exports.HandoffDto = exports.RegisterAppointmentDto = exports.SaveLeadDataDto = exports.ContactRestrictionDto = exports.InterestFactDto = exports.CompanyInfoDto = exports.PropertyDetailDto = exports.SearchPropertiesDto = exports.AgentBaseDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const client_profile_1 = require("../client-profile");
const reply_validator_1 = require("../reply-validator");
class AgentBaseDto {
    conversationToken;
}
exports.AgentBaseDto = AgentBaseDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(20, 2000),
    __metadata("design:type", String)
], AgentBaseDto.prototype, "conversationToken", void 0);
class SearchPropertiesDto extends AgentBaseDto {
    tipo;
    canton;
    precioMax;
    precioMin;
}
exports.SearchPropertiesDto = SearchPropertiesDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(60),
    __metadata("design:type", String)
], SearchPropertiesDto.prototype, "tipo", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], SearchPropertiesDto.prototype, "canton", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], SearchPropertiesDto.prototype, "precioMax", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], SearchPropertiesDto.prototype, "precioMin", void 0);
class PropertyDetailDto extends AgentBaseDto {
    codigo;
}
exports.PropertyDetailDto = PropertyDetailDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 40),
    __metadata("design:type", String)
], PropertyDetailDto.prototype, "codigo", void 0);
class CompanyInfoDto extends AgentBaseDto {
    tema;
}
exports.CompanyInfoDto = CompanyInfoDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    __metadata("design:type", String)
], CompanyInfoDto.prototype, "tema", void 0);
class InterestFactDto {
    field;
    value;
}
exports.InterestFactDto = InterestFactDto;
__decorate([
    (0, class_validator_1.IsIn)(client_profile_1.PROFILE_FIELDS),
    __metadata("design:type", Object)
], InterestFactDto.prototype, "field", void 0);
__decorate([
    (0, class_validator_1.IsDefined)(),
    __metadata("design:type", Object)
], InterestFactDto.prototype, "value", void 0);
class ContactRestrictionDto {
    text;
    preferences;
}
exports.ContactRestrictionDto = ContactRestrictionDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 400),
    __metadata("design:type", String)
], ContactRestrictionDto.prototype, "text", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], ContactRestrictionDto.prototype, "preferences", void 0);
class SaveLeadDataDto extends AgentBaseDto {
    evidenceMessageId;
    firstName;
    lastName;
    email;
    phone;
    interestFacts;
    contactRestriction;
}
exports.SaveLeadDataDto = SaveLeadDataDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], SaveLeadDataDto.prototype, "evidenceMessageId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], SaveLeadDataDto.prototype, "firstName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], SaveLeadDataDto.prototype, "lastName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(160),
    __metadata("design:type", String)
], SaveLeadDataDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(30),
    __metadata("design:type", String)
], SaveLeadDataDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => InterestFactDto),
    __metadata("design:type", Array)
], SaveLeadDataDto.prototype, "interestFacts", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ContactRestrictionDto),
    __metadata("design:type", ContactRestrictionDto)
], SaveLeadDataDto.prototype, "contactRestriction", void 0);
class RegisterAppointmentDto extends AgentBaseDto {
    googleEventId;
    startsAt;
    endsAt;
    propertyCode;
}
exports.RegisterAppointmentDto = RegisterAppointmentDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 200),
    __metadata("design:type", String)
], RegisterAppointmentDto.prototype, "googleEventId", void 0);
__decorate([
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", String)
], RegisterAppointmentDto.prototype, "startsAt", void 0);
__decorate([
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", String)
], RegisterAppointmentDto.prototype, "endsAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    __metadata("design:type", String)
], RegisterAppointmentDto.prototype, "propertyCode", void 0);
class HandoffDto extends AgentBaseDto {
    motivo;
}
exports.HandoffDto = HandoffDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 300),
    __metadata("design:type", String)
], HandoffDto.prototype, "motivo", void 0);
class AvailabilityDto extends AgentBaseDto {
    dia;
}
exports.AvailabilityDto = AvailabilityDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(10),
    __metadata("design:type", String)
], AvailabilityDto.prototype, "dia", void 0);
class BookAppointmentDto extends AgentBaseDto {
    inicio;
    codigo;
}
exports.BookAppointmentDto = BookAppointmentDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(10, 40),
    __metadata("design:type", String)
], BookAppointmentDto.prototype, "inicio", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    __metadata("design:type", String)
], BookAppointmentDto.prototype, "codigo", void 0);
class AlertsPreferenceDto extends AgentBaseDto {
    evidenceMessageId;
    criterio;
}
exports.AlertsPreferenceDto = AlertsPreferenceDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AlertsPreferenceDto.prototype, "evidenceMessageId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(400),
    __metadata("design:type", String)
], AlertsPreferenceDto.prototype, "criterio", void 0);
class ValidateReplyDto extends AgentBaseDto {
    reply;
    intent;
    facts;
    model;
    latencyMs;
    toolsUsed;
}
exports.ValidateReplyDto = ValidateReplyDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 4000),
    __metadata("design:type", String)
], ValidateReplyDto.prototype, "reply", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(reply_validator_1.ALLOWED_INTENTS),
    __metadata("design:type", String)
], ValidateReplyDto.prototype, "intent", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    __metadata("design:type", Array)
], ValidateReplyDto.prototype, "facts", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(60),
    __metadata("design:type", String)
], ValidateReplyDto.prototype, "model", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], ValidateReplyDto.prototype, "latencyMs", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(30),
    __metadata("design:type", Array)
], ValidateReplyDto.prototype, "toolsUsed", void 0);
class ReplySentDto extends AgentBaseDto {
    chatwootMessageIds;
    texts;
}
exports.ReplySentDto = ReplySentDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(5),
    (0, class_validator_1.IsInt)({ each: true }),
    __metadata("design:type", Array)
], ReplySentDto.prototype, "chatwootMessageIds", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(5),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], ReplySentDto.prototype, "texts", void 0);
//# sourceMappingURL=agent-tools.dto.js.map