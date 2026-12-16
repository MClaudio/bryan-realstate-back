"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeadsModule = void 0;
const common_1 = require("@nestjs/common");
const clients_module_1 = require("../clients/clients.module");
const notifications_module_1 = require("../notifications/notifications.module");
const lead_capture_module_1 = require("../lead-capture/lead-capture.module");
const internal_module_1 = require("../internal/internal.module");
const leads_controller_1 = require("./leads.controller");
const leads_service_1 = require("./leads.service");
const appointments_controller_1 = require("./appointments.controller");
const appointments_service_1 = require("./appointments.service");
const lead_reports_controller_1 = require("./lead-reports.controller");
const lead_reports_service_1 = require("./lead-reports.service");
const integrations_controller_1 = require("./integrations.controller");
const google_calendar_module_1 = require("../google-calendar/google-calendar.module");
const outreach_module_1 = require("../outreach/outreach.module");
let LeadsModule = class LeadsModule {
};
exports.LeadsModule = LeadsModule;
exports.LeadsModule = LeadsModule = __decorate([
    (0, common_1.Module)({
        imports: [clients_module_1.ClientsModule, notifications_module_1.NotificationsModule, lead_capture_module_1.LeadCaptureModule, internal_module_1.InternalModule, google_calendar_module_1.GoogleCalendarModule, outreach_module_1.OutreachModule],
        controllers: [leads_controller_1.LeadsController, appointments_controller_1.AppointmentsController, lead_reports_controller_1.LeadReportsController, integrations_controller_1.IntegrationsController],
        providers: [leads_service_1.LeadsService, appointments_service_1.AppointmentsService, lead_reports_service_1.LeadReportsService],
    })
], LeadsModule);
//# sourceMappingURL=leads.module.js.map