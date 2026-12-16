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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var InternalAuthGuard_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.InternalAuthGuard = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt = __importStar(require("jsonwebtoken"));
const crypto_1 = require("crypto");
const redis_module_1 = require("../redis/redis.module");
const internal_signature_1 = require("./internal-signature");
const safeEqual = (a, b) => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && (0, crypto_1.timingSafeEqual)(x, y);
};
let InternalAuthGuard = InternalAuthGuard_1 = class InternalAuthGuard {
    config;
    redis;
    logger = new common_1.Logger(InternalAuthGuard_1.name);
    constructor(config, redis) {
        this.config = config;
        this.redis = redis;
    }
    async canActivate(context) {
        if (this.config.get('LEAD_CAPTURE_ENABLED') !== 'true') {
            throw new common_1.NotFoundException();
        }
        const secret = this.config.get('N8N_HMAC_SECRET') ?? '';
        const req = context.switchToHttp().getRequest();
        const path = String(req.originalUrl ?? req.url ?? '');
        const header = String(req.headers['authorization'] ?? '');
        const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
        if (!token)
            throw new common_1.UnauthorizedException('Falta el token interno.');
        let claims;
        try {
            claims = jwt.verify(token, secret, {
                algorithms: ['HS256'],
                audience: internal_signature_1.INTERNAL_AUDIENCE,
                issuer: internal_signature_1.INTERNAL_ISSUER,
                clockTolerance: 30,
            });
        }
        catch (error) {
            this.logger.warn(`Token interno inválido en ${req.method} ${path}: ${error instanceof Error ? error.message : error}`);
            throw new common_1.UnauthorizedException('Token interno inválido.');
        }
        if (typeof claims.iat !== 'number' ||
            typeof claims.exp !== 'number' ||
            claims.exp - claims.iat > internal_signature_1.MAX_TOKEN_LIFETIME_SECONDS) {
            throw new common_1.UnauthorizedException('Token interno con vigencia no permitida.');
        }
        if (typeof claims.jti !== 'string' ||
            !/^[A-Za-z0-9_.:-]{8,128}$/.test(claims.jti)) {
            throw new common_1.UnauthorizedException('Token interno sin jti válido.');
        }
        if (String(claims.m).toUpperCase() !== String(req.method).toUpperCase()) {
            throw new common_1.UnauthorizedException('Token interno para otro método.');
        }
        if (typeof claims.p !== 'string' || !safeEqual(claims.p, path)) {
            throw new common_1.UnauthorizedException('Token interno para otra ruta.');
        }
        const rawBody = req.rawBody ?? Buffer.alloc(0);
        if (typeof claims.bh !== 'string' || !safeEqual(claims.bh, (0, internal_signature_1.sha256Hex)(rawBody))) {
            throw new common_1.UnauthorizedException('El body no coincide con el firmado.');
        }
        let stored;
        try {
            const ttl = Math.max(60, claims.exp - Math.floor(Date.now() / 1000) + 60);
            stored = await this.redis.set(`bre:jti:${claims.jti}`, '1', 'EX', ttl, 'NX');
        }
        catch {
            throw new common_1.ServiceUnavailableException('No se pudo verificar el token (Redis no disponible).');
        }
        if (stored !== 'OK')
            throw new common_1.UnauthorizedException('Token interno ya usado.');
        return true;
    }
};
exports.InternalAuthGuard = InternalAuthGuard;
exports.InternalAuthGuard = InternalAuthGuard = InternalAuthGuard_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(redis_module_1.REDIS_CLIENT)),
    __metadata("design:paramtypes", [config_1.ConfigService, Function])
], InternalAuthGuard);
//# sourceMappingURL=internal-auth.guard.js.map