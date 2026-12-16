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
var EvolutionApiService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.EvolutionApiService = void 0;
exports.parseState = parseState;
exports.evolutionMessage = evolutionMessage;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const TIMEOUT_MS = 10_000;
const STATE_CACHE_MS = 20_000;
const LOGOUT_RECHECK_DELAYS_MS = [0, 1_500, 3_000];
let EvolutionApiService = EvolutionApiService_1 = class EvolutionApiService {
    config;
    logger = new common_1.Logger(EvolutionApiService_1.name);
    stateCache = new Map();
    constructor(config) {
        this.config = config;
    }
    get configured() {
        return Boolean(this.baseUrl() && this.apiKey());
    }
    async connectionState(instance) {
        if (!this.configured)
            return 'unknown';
        let state;
        try {
            const res = await this.request('GET', `/instance/connectionState/${encodeURIComponent(instance)}`);
            if (res.status === 404)
                state = 'not_found';
            else if (res.status >= 400) {
                this.logger.warn(`Evolution connectionState(${instance}) respondió ${res.status}`);
                state = 'unknown';
            }
            else
                state = parseState(res.data);
        }
        catch (error) {
            this.logger.warn(`No se pudo consultar Evolution (${instance}): ${errorMessage(error)}`);
            state = 'unknown';
        }
        this.stateCache.set(instance, { at: Date.now(), state });
        return state;
    }
    async cachedConnectionState(instance) {
        const hit = this.stateCache.get(instance);
        if (hit && Date.now() - hit.at < STATE_CACHE_MS)
            return hit.state;
        return this.connectionState(instance);
    }
    async sendText(instance, phone, text) {
        if (!this.configured)
            return {
                ok: false,
                error: 'Evolution no está configurado (EVOLUTION_API_URL / EVOLUTION_API_KEY)',
            };
        const number = String(phone ?? '').replace(/\D/g, '');
        if (!number)
            return { ok: false, error: 'teléfono vacío' };
        try {
            const res = await this.request('POST', `/message/sendText/${encodeURIComponent(instance)}`, { number, text });
            if (res.status >= 400) {
                const detail = typeof res.data?.message === 'string' ? `: ${res.data.message}` : '';
                return {
                    ok: false,
                    error: `Evolution respondió ${res.status}${detail}`.slice(0, 300),
                };
            }
            return { ok: true };
        }
        catch (error) {
            return {
                ok: false,
                error: `Evolution no respondió: ${errorMessage(error)}`.slice(0, 300),
            };
        }
    }
    async connect(instance) {
        if (!this.configured) {
            throw new common_1.ServiceUnavailableException('Evolution no está configurado: faltan EVOLUTION_API_URL y EVOLUTION_API_KEY en el .env del backend.');
        }
        this.stateCache.delete(instance);
        let res;
        try {
            res = await this.request('GET', `/instance/connect/${encodeURIComponent(instance)}`);
        }
        catch (error) {
            this.logger.warn(`No se pudo pedir el QR a Evolution (${instance}): ${errorMessage(error)}`);
            throw evolutionError('Evolution no respondió. Revisa que el servidor esté en línea.');
        }
        if (res.status === 404) {
            throw new common_1.NotFoundException(`La instancia "${instance}" no existe en Evolution.`);
        }
        if (res.status === 401 || res.status === 403) {
            this.logger.warn(`Evolution rechazó la API Key (${res.status})`);
            throw evolutionError('Evolution rechazó la API Key Global. Revisa EVOLUTION_API_KEY.');
        }
        if (res.status >= 400) {
            const detail = evolutionMessage(res.data);
            this.logger.warn(`Evolution connect(${instance}) respondió ${res.status}${detail ? `: ${detail}` : ''}`);
            throw evolutionError(`Evolution respondió con error (${res.status}).`);
        }
        const data = res.data ?? {};
        const qr = toDataUrl(data.base64);
        const pairingCode = typeof data.pairingCode === 'string' && data.pairingCode
            ? data.pairingCode
            : null;
        const reported = parseState(data);
        const state = qr
            ? 'connecting'
            : reported === 'unknown'
                ? 'connecting'
                : reported;
        return { state, qr, pairingCode };
    }
    async logout(instance) {
        if (!this.configured) {
            throw new common_1.ServiceUnavailableException('Evolution no está configurado: faltan EVOLUTION_API_URL y EVOLUTION_API_KEY en el .env del backend.');
        }
        this.stateCache.delete(instance);
        let res;
        try {
            res = await this.request('DELETE', `/instance/logout/${encodeURIComponent(instance)}`);
        }
        catch (error) {
            this.logger.warn(`No se pudo desvincular en Evolution (${instance}): ${errorMessage(error)}`);
            throw evolutionError('Evolution no respondió. Revisa que el servidor esté en línea.');
        }
        if (res.status === 404) {
            throw new common_1.NotFoundException(`La instancia "${instance}" no existe en Evolution.`);
        }
        if (res.status === 401 || res.status === 403) {
            this.logger.warn(`Evolution rechazó la API Key (${res.status})`);
            throw evolutionError('Evolution rechazó la API Key Global. Revisa EVOLUTION_API_KEY.');
        }
        if (res.status >= 400) {
            const detail = evolutionMessage(res.data);
            this.logger.warn(`Evolution logout(${instance}) respondió ${res.status}${detail ? `: ${detail}` : ''}`);
            const state = await this.stateAfterLogout(instance);
            if (state === 'open' || state === 'unknown') {
                throw evolutionError(`Evolution no pudo desvincular la línea (${res.status}${detail ? `: ${detail}` : ''}). ` +
                    'Inténtalo de nuevo en unos segundos o ciérrala desde el celular (Dispositivos vinculados).');
            }
            this.logger.log(`Evolution logout(${instance}): la línea quedó en "${state}" pese al ${res.status}`);
            return { state };
        }
        this.stateCache.set(instance, { at: Date.now(), state: 'close' });
        return { state: 'close' };
    }
    async stateAfterLogout(instance) {
        let state = 'unknown';
        for (const delay of LOGOUT_RECHECK_DELAYS_MS) {
            if (delay)
                await this.sleep(delay);
            state = await this.connectionState(instance);
            if (state !== 'open' && state !== 'unknown')
                return state;
        }
        return state;
    }
    sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
    baseUrl() {
        return String(this.config.get('EVOLUTION_API_URL') ?? '')
            .trim()
            .replace(/\/+$/, '');
    }
    apiKey() {
        return String(this.config.get('EVOLUTION_API_KEY') ?? '').trim();
    }
    async request(method, path, body) {
        const res = await fetch(`${this.baseUrl()}${path}`, {
            method,
            headers: {
                apikey: this.apiKey(),
                accept: 'application/json',
                ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
            },
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const text = await res.text();
        let data = null;
        try {
            const parsed = text ? JSON.parse(text) : null;
            data =
                parsed && typeof parsed === 'object'
                    ? parsed
                    : null;
        }
        catch {
            data = null;
        }
        return { status: res.status, data };
    }
};
exports.EvolutionApiService = EvolutionApiService;
exports.EvolutionApiService = EvolutionApiService = EvolutionApiService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], EvolutionApiService);
function parseState(data) {
    if (!data)
        return 'unknown';
    const nested = data.instance && typeof data.instance === 'object'
        ? data.instance
        : null;
    const value = nested?.state ?? data.state;
    const raw = typeof value === 'string' ? value.toLowerCase() : '';
    if (raw === 'open')
        return 'open';
    if (raw === 'connecting')
        return 'connecting';
    if (raw === 'close' || raw === 'closed' || raw === 'refused')
        return 'close';
    return 'unknown';
}
function toDataUrl(value) {
    if (typeof value !== 'string' || !value.trim())
        return null;
    const v = value.trim();
    return v.startsWith('data:image') ? v : `data:image/png;base64,${v}`;
}
function evolutionError(message) {
    return new common_1.HttpException({ statusCode: common_1.HttpStatus.FAILED_DEPENDENCY, message }, common_1.HttpStatus.FAILED_DEPENDENCY);
}
function evolutionMessage(data) {
    if (!data)
        return '';
    const response = data.response && typeof data.response === 'object'
        ? data.response
        : null;
    const raw = response?.message ?? data.message ?? data.error ?? '';
    const asText = (m) => typeof m === 'string' ? m : (JSON.stringify(m) ?? '');
    const text = Array.isArray(raw) ? raw.map(asText).join('; ') : asText(raw);
    return text.trim().slice(0, 200);
}
function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
//# sourceMappingURL=evolution-api.service.js.map