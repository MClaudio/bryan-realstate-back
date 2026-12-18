import { allowedOrigins, isOriginAllowed } from './cors';

const prod = { NODE_ENV: 'production', FRONT_URL: 'https://app.ejemplo.com/', CORS_ORIGINS: 'https://otro.ejemplo.com, no-url' } as any;

describe('cors', () => {
  it('arma la lista a partir de las variables', () => {
    expect(allowedOrigins(prod)).toEqual(['https://app.ejemplo.com', 'https://otro.ejemplo.com']);
  });

  it('en producción solo admite los orígenes configurados', () => {
    expect(isOriginAllowed('https://app.ejemplo.com', prod)).toBe(true);
    expect(isOriginAllowed('https://otro.ejemplo.com', prod)).toBe(true);
    expect(isOriginAllowed('https://evil.com', prod)).toBe(false);
    expect(isOriginAllowed('https://app.ejemplo.com.evil.com', prod)).toBe(false);
  });

  it('admite peticiones sin Origin y cualquier origen fuera de producción', () => {
    expect(isOriginAllowed(undefined, prod)).toBe(true);
    expect(isOriginAllowed('http://localhost:5173', { NODE_ENV: 'development' } as any)).toBe(true);
  });
});
