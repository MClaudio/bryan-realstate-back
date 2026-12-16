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
exports.ListSocialPostsQuery = exports.PropertyKeywordsDto = exports.TestMatchDto = exports.UpdateSocialPostDto = exports.CreateSocialPostDto = void 0;
const client_1 = require("@prisma/client");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
class CreateSocialPostDto {
    platform;
    sourceType;
    url;
    externalPostId;
    propertyId;
    keywords;
    matchAnyComment;
    dmTemplate;
    publicReplyVariants;
    autoReplyEnabled;
    startsAt;
    endsAt;
    isActive;
    waChannel;
}
exports.CreateSocialPostDto = CreateSocialPostDto;
__decorate([
    (0, class_validator_1.IsEnum)(client_1.SocialPlatform),
    __metadata("design:type", String)
], CreateSocialPostDto.prototype, "platform", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.PostSourceType),
    __metadata("design:type", String)
], CreateSocialPostDto.prototype, "sourceType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(600),
    __metadata("design:type", String)
], CreateSocialPostDto.prototype, "url", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], CreateSocialPostDto.prototype, "externalPostId", void 0);
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateSocialPostDto.prototype, "propertyId", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.Length)(1, 60, { each: true }),
    __metadata("design:type", Array)
], CreateSocialPostDto.prototype, "keywords", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateSocialPostDto.prototype, "matchAnyComment", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", Object)
], CreateSocialPostDto.prototype, "dmTemplate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(10),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.MaxLength)(300, { each: true }),
    __metadata("design:type", Array)
], CreateSocialPostDto.prototype, "publicReplyVariants", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateSocialPostDto.prototype, "autoReplyEnabled", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", Object)
], CreateSocialPostDto.prototype, "startsAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", Object)
], CreateSocialPostDto.prototype, "endsAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateSocialPostDto.prototype, "isActive", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsEnum)(client_1.WhatsappLineCode),
    __metadata("design:type", Object)
], CreateSocialPostDto.prototype, "waChannel", void 0);
class UpdateSocialPostDto {
    url;
    externalPostId;
    propertyId;
    keywords;
    matchAnyComment;
    dmTemplate;
    publicReplyVariants;
    autoReplyEnabled;
    startsAt;
    endsAt;
    isActive;
    waChannel;
}
exports.UpdateSocialPostDto = UpdateSocialPostDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(600),
    __metadata("design:type", String)
], UpdateSocialPostDto.prototype, "url", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], UpdateSocialPostDto.prototype, "externalPostId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], UpdateSocialPostDto.prototype, "propertyId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.Length)(1, 60, { each: true }),
    __metadata("design:type", Array)
], UpdateSocialPostDto.prototype, "keywords", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateSocialPostDto.prototype, "matchAnyComment", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", Object)
], UpdateSocialPostDto.prototype, "dmTemplate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(10),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.MaxLength)(300, { each: true }),
    __metadata("design:type", Array)
], UpdateSocialPostDto.prototype, "publicReplyVariants", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateSocialPostDto.prototype, "autoReplyEnabled", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", Object)
], UpdateSocialPostDto.prototype, "startsAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsISO8601)(),
    __metadata("design:type", Object)
], UpdateSocialPostDto.prototype, "endsAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateSocialPostDto.prototype, "isActive", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsEnum)(client_1.WhatsappLineCode),
    __metadata("design:type", Object)
], UpdateSocialPostDto.prototype, "waChannel", void 0);
class TestMatchDto {
    platform;
    externalPostId;
    text;
    authorName;
}
exports.TestMatchDto = TestMatchDto;
__decorate([
    (0, class_validator_1.IsEnum)(client_1.SocialPlatform),
    __metadata("design:type", String)
], TestMatchDto.prototype, "platform", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], TestMatchDto.prototype, "externalPostId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 1000),
    __metadata("design:type", String)
], TestMatchDto.prototype, "text", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], TestMatchDto.prototype, "authorName", void 0);
class PropertyKeywordsDto {
    keywords;
}
exports.PropertyKeywordsDto = PropertyKeywordsDto;
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.Length)(1, 60, { each: true }),
    __metadata("design:type", Array)
], PropertyKeywordsDto.prototype, "keywords", void 0);
class ListSocialPostsQuery {
    platform;
    propertyId;
    active;
}
exports.ListSocialPostsQuery = ListSocialPostsQuery;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.SocialPlatform),
    __metadata("design:type", String)
], ListSocialPostsQuery.prototype, "platform", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], ListSocialPostsQuery.prototype, "propertyId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => String),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ListSocialPostsQuery.prototype, "active", void 0);
//# sourceMappingURL=social-post.dto.js.map