"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PropertyAlertsModule = void 0;
const common_1 = require("@nestjs/common");
const ai_module_1 = require("../ai/ai.module");
const files_module_1 = require("../files/files.module");
const lead_capture_module_1 = require("../lead-capture/lead-capture.module");
const notifications_module_1 = require("../notifications/notifications.module");
const recommendations_module_1 = require("../recommendations/recommendations.module");
const property_alerts_controller_1 = require("./property-alerts.controller");
const property_alerts_service_1 = require("./property-alerts.service");
let PropertyAlertsModule = class PropertyAlertsModule {
};
exports.PropertyAlertsModule = PropertyAlertsModule;
exports.PropertyAlertsModule = PropertyAlertsModule = __decorate([
    (0, common_1.Module)({
        imports: [ai_module_1.AiModule, files_module_1.FilesModule, lead_capture_module_1.LeadCaptureModule, notifications_module_1.NotificationsModule, recommendations_module_1.RecommendationsModule],
        controllers: [property_alerts_controller_1.PropertyAlertsController],
        providers: [property_alerts_service_1.PropertyAlertsService],
        exports: [property_alerts_service_1.PropertyAlertsService],
    })
], PropertyAlertsModule);
//# sourceMappingURL=property-alerts.module.js.map