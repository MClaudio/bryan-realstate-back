"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var N8nClientService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.N8nClientService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const crypto_1 = require("crypto");
const jwt = __importStar(require("jsonwebtoken"));
const TOKEN_TTL_SECONDS = 60;
const DEFAULT_TIMEOUT_MS = 15_000;
let N8nClientService = N8nClientService_1 = class N8nClientService {
    config;
    logger = new common_1.Logger(N8nClientService_1.name);
    constructor(config) {
        this.config = config;
    }
    get enabled() {
        return this.config.get('LEAD_CAPTURE_ENABLED') === 'true';
    }
    signToken(flow) {
        const secret = this.config.get('N8N_JWT_SECRET') ?? '';
        return jwt.sign({ scope: 'bre-internal' }, secret, {
            algorithm: 'HS256',
            issuer: 'bryan-backend',
            audience: flow,
            jwtid: (0, crypto_1.randomUUID)(),
            expiresIn: TOKEN_TTL_SECONDS,
        });
    }
    async call(flow, body, timeoutMs = DEFAULT_TIMEOUT_MS) {
        if (!this.enabled) {
            return { ok: false, status: 0, error: 'LEAD_CAPTURE_ENABLED=false' };
        }
        const base = String(this.config.get('N8N_INTERNAL_URL')).replace(/\/+$/, '');
        const url = `${base}/webhook/bre/${flow}`;
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    authorization: `Bearer ${this.signToken(flow)}`,
                },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(timeoutMs),
            });
            const text = await res.text();
            let data;
            try {
                data = text ? JSON.parse(text) : undefined;
            }
            catch {
                data = undefined;
            }
            if (!res.ok) {
                this.logger.warn(`n8n ${flow} respondió ${res.status}`);
                return { ok: false, status: res.status, data, error: `HTTP ${res.status}` };
            }
            return { ok: true, status: res.status, data };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.logger.warn(`No se pudo llamar a n8n ${flow}: ${message}`);
            return { ok: false, status: 0, error: message };
        }
    }
};
exports.N8nClientService = N8nClientService;
exports.N8nClientService = N8nClientService = N8nClientService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], N8nClientService);
//# sourceMappingURL=n8n-client.service.js.map