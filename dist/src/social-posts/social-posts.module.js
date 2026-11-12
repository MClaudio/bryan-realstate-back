"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SocialPostsModule = void 0;
const common_1 = require("@nestjs/common");
const lead_capture_module_1 = require("../lead-capture/lead-capture.module");
const social_posts_controller_1 = require("./social-posts.controller");
const social_posts_service_1 = require("./social-posts.service");
let SocialPostsModule = class SocialPostsModule {
};
exports.SocialPostsModule = SocialPostsModule;
exports.SocialPostsModule = SocialPostsModule = __decorate([
    (0, common_1.Module)({
        imports: [lead_capture_module_1.LeadCaptureModule],
        controllers: [social_posts_controller_1.SocialPostsController],
        providers: [social_posts_service_1.SocialPostsService],
        exports: [social_posts_service_1.SocialPostsService],
    })
], SocialPostsModule);
//# sourceMappingURL=social-posts.module.js.map