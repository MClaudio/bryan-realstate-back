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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SocialPostsController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const permissions_guard_1 = require("../profiles/permissions.guard");
const require_permission_decorator_1 = require("../profiles/require-permission.decorator");
const social_post_dto_1 = require("./dto/social-post.dto");
const social_posts_service_1 = require("./social-posts.service");
let SocialPostsController = class SocialPostsController {
    posts;
    constructor(posts) {
        this.posts = posts;
    }
    list(query) {
        return this.posts.list(query);
    }
    recent(platform) {
        return this.posts.recent(platform);
    }
    testMatch(dto) {
        return this.posts.testMatch(dto);
    }
    migrate(req) {
        return this.posts.migratePropertyUrls(req.user?.userId ?? null);
    }
    getKeywords(propertyId) {
        return this.posts.getPropertyKeywords(propertyId);
    }
    setKeywords(propertyId, dto) {
        return this.posts.setPropertyKeywords(propertyId, dto.keywords);
    }
    create(req, dto) {
        return this.posts.create(dto, req.user?.userId ?? null);
    }
    update(id, dto) {
        return this.posts.update(id, dto);
    }
    remove(id) {
        return this.posts.remove(id);
    }
};
exports.SocialPostsController = SocialPostsController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'access'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [social_post_dto_1.ListSocialPostsQuery]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('recent'),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'create', { orActions: ['edit'] }),
    __param(0, (0, common_1.Query)('platform', new common_1.ParseEnumPipe(client_1.SocialPlatform))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "recent", null);
__decorate([
    (0, common_1.Post)('test-match'),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'access'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [social_post_dto_1.TestMatchDto]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "testMatch", null);
__decorate([
    (0, common_1.Post)('migrate-property-urls'),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'create'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "migrate", null);
__decorate([
    (0, common_1.Get)('property/:propertyId/keywords'),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'access'),
    __param(0, (0, common_1.Param)('propertyId', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "getKeywords", null);
__decorate([
    (0, common_1.Put)('property/:propertyId/keywords'),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'edit', { orActions: ['create'] }),
    __param(0, (0, common_1.Param)('propertyId', new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, social_post_dto_1.PropertyKeywordsDto]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "setKeywords", null);
__decorate([
    (0, common_1.Post)(),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'create'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, social_post_dto_1.CreateSocialPostDto]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'edit'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, social_post_dto_1.UpdateSocialPostDto]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, require_permission_decorator_1.RequirePermission)('social_posts', 'delete'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SocialPostsController.prototype, "remove", null);
exports.SocialPostsController = SocialPostsController = __decorate([
    (0, common_1.Controller)('social-posts'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [social_posts_service_1.SocialPostsService])
], SocialPostsController);
//# sourceMappingURL=social-posts.controller.js.map