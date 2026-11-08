import { Logger } from '@nestjs/common';

/**
 * Validación de variables al arrancar (ConfigModule.forRoot({ validate })).
 * En EasyPanel (plan gratis) las variables viven en un .env montado en /app/.env:
 * si falta un secreto obligatorio el backend NO arranca, en vez de seguir con un valor por defecto.
 *
 * Las claves de Meta, TikTok, WhatsApp, Evolution y Chatwoot NO van aquí: viven en credenciales de n8n.
 */
const MIN_SECRET_LENGTH = 32;

const WEAK_SECRETS = new Set([
  'super-secret-key-change-this',
  'secure-key',
  'defaultSecret',
  'changeme',
  'secret',
]);

const isTrue = (value: unknown): boolean =>
  String(value ?? '')
    .trim()
    .toLowerCase() === 'true';

const isBlank = (value: unknown): boolean =>
  value === undefined || value === null || String(value).trim() === '';

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const key of ['DATABASE_URL', 'JWT_SECRET']) {
    if (isBlank(config[key])) errors.push(`${key} es obligatorio.`);
  }

  if (
    !isBlank(config.JWT_SECRET) &&
    WEAK_SECRETS.has(String(config.JWT_SECRET))
  ) {
    warnings.push(
      'JWT_SECRET usa un valor de ejemplo: cámbialo por uno aleatorio de 32+ caracteres.',
    );
  }

  // Captación de leads (n8n ↔ backend). Solo se exige cuando está activada.
  if (isTrue(config.LEAD_CAPTURE_ENABLED)) {
    if (isBlank(config.N8N_INTERNAL_URL)) {
      errors.push(
        'N8N_INTERNAL_URL es obligatorio con LEAD_CAPTURE_ENABLED=true (URL interna de n8n, p. ej. http://n8n:5678).',
      );
    } else if (!/^https?:\/\//i.test(String(config.N8N_INTERNAL_URL))) {
      errors.push('N8N_INTERNAL_URL debe empezar con http:// o https://.');
    }
    for (const key of ['N8N_JWT_SECRET', 'N8N_HMAC_SECRET']) {
      const value = String(config[key] ?? '');
      if (value.length < MIN_SECRET_LENGTH || WEAK_SECRETS.has(value)) {
        errors.push(
          `${key} es obligatorio con LEAD_CAPTURE_ENABLED=true y debe tener al menos ${MIN_SECRET_LENGTH} caracteres aleatorios.`,
        );
      }
    }
    if (
      !isBlank(config.N8N_JWT_SECRET) &&
      config.N8N_JWT_SECRET === config.N8N_HMAC_SECRET
    ) {
      errors.push(
        'N8N_JWT_SECRET y N8N_HMAC_SECRET deben ser distintos (uno por dirección).',
      );
    }
  }

  const logger = new Logger('EnvValidation');
  warnings.forEach((w) => logger.warn(w));

  if (errors.length) {
    throw new Error(
      `Configuración inválida (.env):\n - ${errors.join('\n - ')}`,
    );
  }
  return config;
}
