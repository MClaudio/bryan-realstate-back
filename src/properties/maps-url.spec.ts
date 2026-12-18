import { assertMapsUrl } from './maps-url';

describe('assertMapsUrl', () => {
  it.each([
    'https://maps.app.goo.gl/abc123',
    'https://goo.gl/maps/abc',
    'https://www.google.com/maps/place/x/@-2.9,-79.0,17z',
    'https://maps.google.com/?q=-2.9,-79.0',
  ])('acepta %s', (url) => {
    expect(assertMapsUrl(url).protocol).toBe('https:');
  });

  it.each([
    'http://maps.app.goo.gl/abc',
    'http://localhost:3000/api/internal/x',
    'https://127.0.0.1/',
    'https://169.254.169.254/latest/meta-data',
    'https://n8n:5678/',
    'https://evil.com/?x=google.com',
    'https://google.com.evil.com/',
    'https://evilgoogle.com/',
    'https://user:pass@google.com/',
    'https://google.com:8443/',
    'file:///etc/passwd',
    'no-es-url',
  ])('rechaza %s', (url) => {
    expect(() => assertMapsUrl(url)).toThrow();
  });
});
