import { Logger } from '@nestjs/common';
import { parseEncryptionKey } from '../integrations/credentials/credentials-crypto';

/**
 * Validación de variables al arrancar (ConfigModule.forRoot({ validate })).
 * En EasyPanel (plan gratis) las variables viven en un .env montado en /app/.env:
 * si falta un secreto obligatorio el backend NO arranca, en vez de seguir con un valor por defecto.
 *
 * Las claves y tokens de Google, Meta, TikTok y WhatsApp NO van aquí: se configuran en la plataforma
 * (Configuración → Conexiones) y se guardan cifrados con CREDENTIALS_ENCRYPTION_KEY.
 * Chatwoot sigue en credenciales de n8n. De Evolution, el backend solo tiene EVOLUTION_API_URL y
 * EVOLUTION_API_KEY (API Key Global) para ver el estado de las instancias y generar el QR;
 * n8n mantiene su propia credencial para enviar y recibir mensajes.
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

  // Clave para cifrar las credenciales de terceros guardadas en la base (siempre obligatoria).
  if (!parseEncryptionKey(config.CREDENTIALS_ENCRYPTION_KEY)) {
    errors.push(
      'CREDENTIALS_ENCRYPTION_KEY es obligatorio: 32 bytes aleatorios en base64 (genera uno con: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))").',
    );
  } else if (
    [config.JWT_SECRET, config.N8N_JWT_SECRET, config.N8N_HMAC_SECRET].includes(config.CREDENTIALS_ENCRYPTION_KEY)
  ) {
    errors.push('CREDENTIALS_ENCRYPTION_KEY debe ser distinta de los demás secretos.');
  }
  if (!isBlank(config.CREDENTIALS_ENCRYPTION_KEY_OLD) && !parseEncryptionKey(config.CREDENTIALS_ENCRYPTION_KEY_OLD)) {
    errors.push('CREDENTIALS_ENCRYPTION_KEY_OLD no es válida (32 bytes en base64). Quítala si no estás rotando la clave.');
  }

  // JWT_SECRET: un valor de ejemplo permite falsificar sesiones; en producción impide arrancar.
  if (!isBlank(config.JWT_SECRET)) {
    const jwtSecret = String(config.JWT_SECRET);
    if (WEAK_SECRETS.has(jwtSecret)) {
      const msg = 'JWT_SECRET usa un valor de ejemplo: cámbialo por uno aleatorio de 32+ caracteres.';
      if (String(config.NODE_ENV ?? '') === 'production') errors.push(msg);
      else warnings.push(msg);
    } else if (jwtSecret.length < MIN_SECRET_LENGTH) {
      warnings.push(`JWT_SECRET tiene menos de ${MIN_SECRET_LENGTH} caracteres: usa uno aleatorio más largo.`);
    }
  }
  if (!isBlank(config.JWT_REFRESH_SECRET) && config.JWT_REFRESH_SECRET === config.JWT_SECRET) {
    errors.push('JWT_REFRESH_SECRET debe ser distinto de JWT_SECRET (o quítalo: se deriva uno automáticamente).');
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

  // Evolution API (estado y QR de las líneas de WhatsApp). Opcional, pero van las dos juntas.
  const hasEvoUrl = !isBlank(config.EVOLUTION_API_URL);
  const hasEvoKey = !isBlank(config.EVOLUTION_API_KEY);
  if (hasEvoUrl !== hasEvoKey) {
    errors.push(
      'EVOLUTION_API_URL y EVOLUTION_API_KEY van juntas: define las dos (Server URL y API Key Global de Evolution) o ninguna.',
    );
  } else if (hasEvoUrl && !/^https?:\/\//i.test(String(config.EVOLUTION_API_URL).trim())) {
    errors.push('EVOLUTION_API_URL debe empezar con http:// o https://.');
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
