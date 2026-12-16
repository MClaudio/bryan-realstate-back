"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OutreachModule = void 0;
const common_1 = require("@nestjs/common");
const lead_capture_module_1 = require("../lead-capture/lead-capture.module");
const notifications_module_1 = require("../notifications/notifications.module");
const appointment_advisor_notices_service_1 = require("./appointment-advisor-notices.service");
const appointment_reminders_service_1 = require("./appointment-reminders.service");
const lead_followups_service_1 = require("./lead-followups.service");
let OutreachModule = class OutreachModule {
};
exports.OutreachModule = OutreachModule;
exports.OutreachModule = OutreachModule = __decorate([
    (0, common_1.Module)({
        imports: [lead_capture_module_1.LeadCaptureModule, notifications_module_1.NotificationsModule],
        providers: [appointment_reminders_service_1.AppointmentRemindersService, lead_followups_service_1.LeadFollowupsService, appointment_advisor_notices_service_1.AppointmentAdvisorNoticesService],
        exports: [appointment_reminders_service_1.AppointmentRemindersService, lead_followups_service_1.LeadFollowupsService, appointment_advisor_notices_service_1.AppointmentAdvisorNoticesService],
    })
], OutreachModule);
//# sourceMappingURL=outreach.module.js.map