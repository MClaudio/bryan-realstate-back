"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdvisorModule = void 0;
const common_1 = require("@nestjs/common");
const clients_module_1 = require("../clients/clients.module");
const google_calendar_module_1 = require("../google-calendar/google-calendar.module");
const internal_module_1 = require("../internal/internal.module");
const advisor_calendar_service_1 = require("./advisor-calendar.service");
const advisor_calendar_tool_service_1 = require("./advisor-calendar-tool.service");
const advisor_tools_controller_1 = require("./advisor-tools.controller");
let AdvisorModule = class AdvisorModule {
};
exports.AdvisorModule = AdvisorModule;
exports.AdvisorModule = AdvisorModule = __decorate([
    (0, common_1.Module)({
        imports: [clients_module_1.ClientsModule, internal_module_1.InternalModule, google_calendar_module_1.GoogleCalendarModule],
        controllers: [advisor_tools_controller_1.AdvisorToolsController],
        providers: [advisor_calendar_service_1.AdvisorCalendarService, advisor_calendar_tool_service_1.AdvisorCalendarToolService],
    })
], AdvisorModule);
//# sourceMappingURL=advisor.module.js.map