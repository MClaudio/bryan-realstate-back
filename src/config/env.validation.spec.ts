import { validateEnv } from './env.validation';

const base = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'j'.repeat(40) };

describe('validateEnv', () => {
  it('acepta la configuración mínima con la captación apagada', () => {
    expect(() => validateEnv({ ...base })).not.toThrow();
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
