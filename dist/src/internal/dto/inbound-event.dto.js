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
exports.HeartbeatDto = exports.InboundCommentDto = exports.InboundEventDto = void 0;
const class_validator_1 = require("class-validator");
const client_1 = require("@prisma/client");
class InboundEventDto {
    eventId;
    type;
    occurredAt;
    data;
}
exports.InboundEventDto = InboundEventDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], InboundEventDto.prototype, "eventId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 60),
    __metadata("design:type", String)
], InboundEventDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", String)
], InboundEventDto.prototype, "occurredAt", void 0);
__decorate([
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], InboundEventDto.prototype, "data", void 0);
class InboundCommentDto extends InboundEventDto {
    source;
}
exports.InboundCommentDto = InboundCommentDto;
__decorate([
    (0, class_validator_1.IsIn)([client_1.IntegrationSource.META, client_1.IntegrationSource.TIKTOK]),
    __metadata("design:type", String)
], InboundCommentDto.prototype, "source", void 0);
class HeartbeatDto {
    source;
    lastEventAt;
    lastError;
    credentialExpiresAt;
    meta;
}
exports.HeartbeatDto = HeartbeatDto;
__decorate([
    (0, class_validator_1.IsIn)(Object.values(client_1.IntegrationSource)),
    __metadata("design:type", String)
], HeartbeatDto.prototype, "source", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", String)
], HeartbeatDto.prototype, "lastEventAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], HeartbeatDto.prototype, "lastError", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", String)
], HeartbeatDto.prototype, "credentialExpiresAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], HeartbeatDto.prototype, "meta", void 0);
//# sourceMappingURL=inbound-event.dto.js.map