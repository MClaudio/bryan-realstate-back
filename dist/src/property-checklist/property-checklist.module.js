"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PropertyChecklistModule = void 0;
const common_1 = require("@nestjs/common");
const property_checklist_service_1 = require("./property-checklist.service");
const property_checklist_controller_1 = require("./property-checklist.controller");
const prisma_module_1 = require("../prisma/prisma.module");
let PropertyChecklistModule = class PropertyChecklistModule {
};
exports.PropertyChecklistModule = PropertyChecklistModule;
exports.PropertyChecklistModule = PropertyChecklistModule = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule],
        controllers: [property_checklist_controller_1.PropertyChecklistController],
        providers: [property_checklist_service_1.PropertyChecklistService],
    })
], PropertyChecklistModule);
//# sourceMappingURL=property-checklist.module.js.map