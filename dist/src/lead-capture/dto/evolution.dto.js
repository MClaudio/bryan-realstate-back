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
exports.OutboundEvolutionMessageDto = exports.InboundEvolutionDto = exports.EvolutionMessageDataDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
class EvolutionMessageDataDto {
    instance;
    messageId;
    remoteJid;
    phone;
    fromMe;
    pushName;
    timestamp;
    messageType;
    text;
    quotedStanzaId;
    quotedRemoteJid;
    mediaType;
    transcription;
    import;
}
exports.EvolutionMessageDataDto = EvolutionMessageDataDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 60),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "instance", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "messageId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 200),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "remoteJid", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], EvolutionMessageDataDto.prototype, "fromMe", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "pushName", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], EvolutionMessageDataDto.prototype, "timestamp", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(60),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "messageType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(8000),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "text", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "quotedStanzaId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "quotedRemoteJid", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['audio', 'image', 'video', 'document', 'sticker', 'location', 'contact', 'other']),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "mediaType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(8000),
    __metadata("design:type", String)
], EvolutionMessageDataDto.prototype, "transcription", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], EvolutionMessageDataDto.prototype, "import", void 0);
class InboundEvolutionDto {
    eventId;
    type;
    occurredAt;
    data;
}
exports.InboundEvolutionDto = InboundEvolutionDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], InboundEvolutionDto.prototype, "eventId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 60),
    __metadata("design:type", String)
], InboundEvolutionDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", String)
], InboundEvolutionDto.prototype, "occurredAt", void 0);
__decorate([
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => EvolutionMessageDataDto),
    __metadata("design:type", EvolutionMessageDataDto)
], InboundEvolutionDto.prototype, "data", void 0);
class OutboundEvolutionMessageDto {
    instance;
    messageId;
    phone;
    text;
    senderType;
    sentAt;
}
exports.OutboundEvolutionMessageDto = OutboundEvolutionMessageDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 60),
    __metadata("design:type", String)
], OutboundEvolutionMessageDto.prototype, "instance", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], OutboundEvolutionMessageDto.prototype, "messageId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(5, 40),
    __metadata("design:type", String)
], OutboundEvolutionMessageDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(8000),
    __metadata("design:type", String)
], OutboundEvolutionMessageDto.prototype, "text", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['BOT', 'AGENT']),
    __metadata("design:type", String)
], OutboundEvolutionMessageDto.prototype, "senderType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", String)
], OutboundEvolutionMessageDto.prototype, "sentAt", void 0);
//# sourceMappingURL=evolution.dto.js.map