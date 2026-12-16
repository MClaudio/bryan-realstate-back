import { validateEnv } from './env.validation';

const KEY = Buffer.alloc(32, 7).toString('base64');
const base = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'j'.repeat(40), CREDENTIALS_ENCRYPTION_KEY: KEY };

describe('validateEnv', () => {
  it('acepta la configuración mínima con la captación apagada', () => {
    expect(() => validateEnv({ ...base })).not.toThrow();
  });

  it('exige una clave de cifrado de 32 bytes, distinta de los demás secretos', () => {
    expect(() => validateEnv({ ...base, CREDENTIALS_ENCRYPTION_KEY: undefined })).toThrow(/CREDENTIALS_ENCRYPTION_KEY es obligatorio/);
    expect(() => validateEnv({ ...base, CREDENTIALS_ENCRYPTION_KEY: 'corta' })).toThrow(/CREDENTIALS_ENCRYPTION_KEY/);
    expect(() => validateEnv({ ...base, CREDENTIALS_ENCRYPTION_KEY: 'a'.repeat(64) })).not.toThrow();
    expect(() => validateEnv({ ...base, JWT_SECRET: KEY })).toThrow(/distinta/);
    expect(() => validateEnv({ ...base, CREDENTIALS_ENCRYPTION_KEY_OLD: 'mala' })).toThrow(/OLD/);
  });

  it('Evolution: URL y API Key van juntas y la URL es http(s)', () => {
    const evo = { EVOLUTION_API_URL: 'https://evo.test', EVOLUTION_API_KEY: 'global-key' };
    expect(() => validateEnv({ ...base, ...evo })).not.toThrow();
    expect(() => validateEnv({ ...base, EVOLUTION_API_URL: evo.EVOLUTION_API_URL })).toThrow(/van juntas/);
    expect(() => validateEnv({ ...base, EVOLUTION_API_KEY: evo.EVOLUTION_API_KEY })).toThrow(/van juntas/);
    expect(() => validateEnv({ ...base, ...evo, EVOLUTION_API_URL: 'evo.test' })).toThrow(/http/);
  });

  it('exige DATABASE_URL y JWT_SECRET', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL.*\n.*JWT_SECRET/s);
  });

  it('con LEAD_CAPTURE_ENABLED=true exige URL interna y secretos fuertes y distintos', () => {
    expect(() =>
      validateEnv({ ...base, LEAD_CAPTURE_ENABLED: 'true' }),
    ).toThrow(/N8N_INTERNAL_URL/);
    expect(() =>
      validateEnv({
        ...base,
        LEAD_CAPTURE_ENABLED: 'true',
        N8N_INTERNAL_URL: 'http://n8n:5678',
        N8N_JWT_SECRET: 'corto',
        N8N_HMAC_SECRET: 'h'.repeat(40),
      }),
    ).toThrow(/N8N_JWT_SECRET/);
    expect(() =>
      validateEnv({
        ...base,
        LEAD_CAPTURE_ENABLED: 'true',
        N8N_INTERNAL_URL: 'http://n8n:5678',
        N8N_JWT_SECRET: 's'.repeat(40),
        N8N_HMAC_SECRET: 's'.repeat(40),
      }),
    ).toThrow(/distintos/);
    expect(() =>
      validateEnv({
        ...base,
        LEAD_CAPTURE_ENABLED: 'true',
        N8N_INTERNAL_URL: 'http://n8n:5678',
        N8N_JWT_SECRET: 'a'.repeat(40),
        N8N_HMAC_SECRET: 'b'.repeat(40),
      }),
    ).not.toThrow();
  });
});
