"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateEnv = validateEnv;
const common_1 = require("@nestjs/common");
const credentials_crypto_1 = require("../integrations/credentials/credentials-crypto");
const MIN_SECRET_LENGTH = 32;
const WEAK_SECRETS = new Set([
    'super-secret-key-change-this',
    'secure-key',
    'defaultSecret',
    'changeme',
    'secret',
]);
const isTrue = (value) => String(value ?? '')
    .trim()
    .toLowerCase() === 'true';
const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';
function validateEnv(config) {
    const errors = [];
    const warnings = [];
    for (const key of ['DATABASE_URL', 'JWT_SECRET']) {
        if (isBlank(config[key]))
            errors.push(`${key} es obligatorio.`);
    }
    if (!(0, credentials_crypto_1.parseEncryptionKey)(config.CREDENTIALS_ENCRYPTION_KEY)) {
        errors.push('CREDENTIALS_ENCRYPTION_KEY es obligatorio: 32 bytes aleatorios en base64 (genera uno con: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))").');
    }
    else if ([config.JWT_SECRET, config.N8N_JWT_SECRET, config.N8N_HMAC_SECRET].includes(config.CREDENTIALS_ENCRYPTION_KEY)) {
        errors.push('CREDENTIALS_ENCRYPTION_KEY debe ser distinta de los demás secretos.');
    }
    if (!isBlank(config.CREDENTIALS_ENCRYPTION_KEY_OLD) && !(0, credentials_crypto_1.parseEncryptionKey)(config.CREDENTIALS_ENCRYPTION_KEY_OLD)) {
        errors.push('CREDENTIALS_ENCRYPTION_KEY_OLD no es válida (32 bytes en base64). Quítala si no estás rotando la clave.');
    }
    if (!isBlank(config.JWT_SECRET) &&
        WEAK_SECRETS.has(String(config.JWT_SECRET))) {
        warnings.push('JWT_SECRET usa un valor de ejemplo: cámbialo por uno aleatorio de 32+ caracteres.');
    }
    if (isTrue(config.LEAD_CAPTURE_ENABLED)) {
        if (isBlank(config.N8N_INTERNAL_URL)) {
            errors.push('N8N_INTERNAL_URL es obligatorio con LEAD_CAPTURE_ENABLED=true (URL interna de n8n, p. ej. http://n8n:5678).');
        }
        else if (!/^https?:\/\//i.test(String(config.N8N_INTERNAL_URL))) {
            errors.push('N8N_INTERNAL_URL debe empezar con http:// o https://.');
        }
        for (const key of ['N8N_JWT_SECRET', 'N8N_HMAC_SECRET']) {
            const value = String(config[key] ?? '');
            if (value.length < MIN_SECRET_LENGTH || WEAK_SECRETS.has(value)) {
                errors.push(`${key} es obligatorio con LEAD_CAPTURE_ENABLED=true y debe tener al menos ${MIN_SECRET_LENGTH} caracteres aleatorios.`);
            }
        }
        if (!isBlank(config.N8N_JWT_SECRET) &&
            config.N8N_JWT_SECRET === config.N8N_HMAC_SECRET) {
            errors.push('N8N_JWT_SECRET y N8N_HMAC_SECRET deben ser distintos (uno por dirección).');
        }
    }
    const hasEvoUrl = !isBlank(config.EVOLUTION_API_URL);
    const hasEvoKey = !isBlank(config.EVOLUTION_API_KEY);
    if (hasEvoUrl !== hasEvoKey) {
        errors.push('EVOLUTION_API_URL y EVOLUTION_API_KEY van juntas: define las dos (Server URL y API Key Global de Evolution) o ninguna.');
    }
    else if (hasEvoUrl && !/^https?:\/\//i.test(String(config.EVOLUTION_API_URL).trim())) {
        errors.push('EVOLUTION_API_URL debe empezar con http:// o https://.');
    }
    const logger = new common_1.Logger('EnvValidation');
    warnings.forEach((w) => logger.warn(w));
    if (errors.length) {
        throw new Error(`Configuración inválida (.env):\n - ${errors.join('\n - ')}`);
    }
    return config;
}
//# sourceMappingURL=env.validation.js.map