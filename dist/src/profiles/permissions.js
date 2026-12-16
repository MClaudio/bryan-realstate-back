"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MODULE_KEYS = exports.MODULES = exports.PERMISSION_ACTIONS = void 0;
exports.sanitizePermissions = sanitizePermissions;
const modules_json_1 = __importDefault(require("./modules.json"));
exports.PERMISSION_ACTIONS = ['access', 'create', 'edit', 'delete', 'view', 'print', 'download', 'notify'];
exports.MODULES = modules_json_1.default;
exports.MODULE_KEYS = exports.MODULES.map((m) => m.key);
function sanitizePermissions(input) {
    const result = {};
    const source = (input && typeof input === 'object' ? input : {});
    for (const mod of exports.MODULES) {
        const raw = source[mod.key];
        if (!raw || typeof raw !== 'object')
            continue;
        const perms = {};
        for (const action of mod.actions) {
            perms[action] = raw[action] === true;
        }
        if (!perms.access) {
            for (const action of mod.actions)
                perms[action] = false;
        }
        result[mod.key] = perms;
    }
    return result;
}
//# sourceMappingURL=permissions.js.map