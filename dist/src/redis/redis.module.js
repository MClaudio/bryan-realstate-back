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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisModule = exports.buildRedisOptions = exports.REDIS_CLIENT = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const ioredis_1 = __importDefault(require("ioredis"));
exports.REDIS_CLIENT = Symbol('REDIS_CLIENT');
const buildRedisOptions = (config) => ({
    host: config.get('REDIS_HOST') || '127.0.0.1',
    port: Number(config.get('REDIS_PORT') || '6379'),
    username: config.get('REDIS_USER') || undefined,
    password: config.get('REDIS_PASSWORD') || undefined,
    maxRetriesPerRequest: null,
});
exports.buildRedisOptions = buildRedisOptions;
let RedisLifecycle = class RedisLifecycle {
    redis;
    constructor(redis) {
        this.redis = redis;
    }
    async onModuleDestroy() {
        await this.redis.quit().catch(() => undefined);
    }
};
RedisLifecycle = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(exports.REDIS_CLIENT)),
    __metadata("design:paramtypes", [ioredis_1.default])
], RedisLifecycle);
let RedisModule = class RedisModule {
};
exports.RedisModule = RedisModule;
exports.RedisModule = RedisModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        providers: [
            {
                provide: exports.REDIS_CLIENT,
                inject: [config_1.ConfigService],
                useFactory: (config) => {
                    const logger = new common_1.Logger('Redis');
                    const client = new ioredis_1.default({ ...(0, exports.buildRedisOptions)(config), lazyConnect: true });
                    client.on('error', (err) => logger.warn(`Redis no disponible: ${err.message}`));
                    return client;
                },
            },
            RedisLifecycle,
        ],
        exports: [exports.REDIS_CLIENT],
    })
], RedisModule);
//# sourceMappingURL=redis.module.js.map