import {
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { EvolutionApiService, parseState } from './evolution-api.service';

const config = (env: Record<string, string | undefined>) =>
  ({ get: (key: string) => env[key] }) as unknown as ConfigService;

const configured = () => {
  const svc = new EvolutionApiService(
    config({
      EVOLUTION_API_URL: 'https://evo.test/',
      EVOLUTION_API_KEY: 'global-key',
    }),
  );
  svc.sleep = () => Promise.resolve();
  return svc;
};

/** Los fallos de Evolution salen como 424 (no 5xx: Cloudflare taparía el mensaje). */
const evolutionFailure = expect.objectContaining({
  constructor: HttpException,
  status: 424,
});

const reply = (status: number, body: unknown) =>
  ({
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }) as Response;

describe('EvolutionApiService', () => {
  const fetchMock = jest.fn();
  const realFetch = global.fetch;

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  describe('mediaBase64', () => {
    it('descarga el archivo de un mensaje recibido', async () => {
      fetchMock.mockResolvedValue(
        reply(201, { mimetype: 'image/jpeg', base64: 'YWJj' }),
      );
      const media = await configured().mediaBase64('asesor', 'ABC');
      expect(media?.mime).toBe('image/jpeg');
      expect(media?.bytes.toString()).toBe('abc');
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(
        'https://evo.test/chat/getBase64FromMediaMessage/asesor',
      );
      expect(JSON.parse(init.body)).toEqual({
        message: { key: { id: 'ABC' } },
        convertToMp4: false,
      });
    });

    it('nunca lanza: null si no está, responde vacío o no contesta', async () => {
      fetchMock.mockResolvedValueOnce(reply(400, { message: 'x' }));
      expect(await configured().mediaBase64('asesor', 'A')).toBeNull();
      fetchMock.mockResolvedValueOnce(reply(201, null));
      expect(await configured().mediaBase64('asesor', 'A')).toBeNull();
      fetchMock.mockRejectedValueOnce(new Error('timeout'));
      expect(await configured().mediaBase64('asesor', 'A')).toBeNull();
    });
  });

  it('no está configurado si falta la URL o la clave', () => {
    expect(
      new EvolutionApiService(config({ EVOLUTION_API_URL: 'https://evo.test' }))
        .configured,
    ).toBe(false);
    expect(
      new EvolutionApiService(config({ EVOLUTION_API_KEY: 'k' })).configured,
    ).toBe(false);
    expect(configured().configured).toBe(true);
  });

  it('consulta el estado con la API Key Global y sin doble barra en la URL', async () => {
    fetchMock.mockResolvedValue(
      reply(200, { instance: { instanceName: 'asesor', state: 'open' } }),
    );
    await expect(configured().connectionState('asesor')).resolves.toBe('open');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://evo.test/instance/connectionState/asesor');
    expect(init.headers.apikey).toBe('global-key');
  });

  it('codifica el nombre de la instancia', async () => {
    fetchMock.mockResolvedValue(reply(200, { state: 'close' }));
    await configured().connectionState('a/b');
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://evo.test/instance/connectionState/a%2Fb',
    );
  });

  it('404 → not_found; caída de red → unknown (sin lanzar)', async () => {
    fetchMock.mockResolvedValueOnce(reply(404, { message: 'not found' }));
    await expect(configured().connectionState('x')).resolves.toBe('not_found');
    fetchMock.mockRejectedValueOnce(new Error('timeout'));
    await expect(configured().connectionState('x')).resolves.toBe('unknown');
  });

  it('cachedConnectionState reutiliza el resultado reciente', async () => {
    fetchMock.mockResolvedValue(reply(200, { instance: { state: 'open' } }));
    const svc = configured();
    await svc.cachedConnectionState('admin');
    await svc.cachedConnectionState('admin');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('connect devuelve el QR como data URL', async () => {
    fetchMock.mockResolvedValue(
      reply(200, {
        pairingCode: 'ABCD1234',
        code: '2@x',
        base64: 'iVBORw0KGgo=',
      }),
    );
    const result = await configured().connect('asesor');
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://evo.test/instance/connect/asesor',
    );
    expect(result).toEqual({
      state: 'connecting',
      qr: 'data:image/png;base64,iVBORw0KGgo=',
      pairingCode: 'ABCD1234',
    });
  });

  it('connect respeta un base64 que ya trae el prefijo', async () => {
    fetchMock.mockResolvedValue(
      reply(200, { base64: 'data:image/png;base64,AAA' }),
    );
    await expect(configured().connect('asesor')).resolves.toMatchObject({
      qr: 'data:image/png;base64,AAA',
    });
  });

  it('connect de una instancia ya vinculada → open sin QR', async () => {
    fetchMock.mockResolvedValue(
      reply(200, { instance: { instanceName: 'asesor', state: 'open' } }),
    );
    await expect(configured().connect('asesor')).resolves.toEqual({
      state: 'open',
      qr: null,
      pairingCode: null,
    });
  });

  it('connect traduce los errores de Evolution', async () => {
    fetchMock.mockResolvedValueOnce(reply(404, {}));
    await expect(configured().connect('x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    fetchMock.mockResolvedValueOnce(reply(401, {}));
    await expect(configured().connect('x')).rejects.toEqual(evolutionFailure);
    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(configured().connect('x')).rejects.toEqual(evolutionFailure);
  });

  it('logout hace DELETE /instance/logout y deja la línea en close', async () => {
    fetchMock.mockResolvedValue(
      reply(200, { status: 'SUCCESS', error: false }),
    );
    const svc = configured();
    await expect(svc.logout('asesor')).resolves.toEqual({ state: 'close' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://evo.test/instance/logout/asesor');
    expect(init.method).toBe('DELETE');
    await expect(svc.cachedConnectionState('asesor')).resolves.toBe('close');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('logout de una línea que ya no estaba vinculada no falla', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply(400, { message: 'The "asesor" instance is not connected' }),
      )
      .mockResolvedValueOnce(reply(200, { instance: { state: 'close' } }));
    await expect(configured().logout('asesor')).resolves.toEqual({
      state: 'close',
    });
  });

  it('logout con 500 de Evolution pero la línea sí quedó cerrada → éxito', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply(500, {
          status: 500,
          error: 'Internal Server Error',
          response: { message: ['Error: Connection Closed'] },
        }),
      )
      .mockResolvedValueOnce(reply(200, { instance: { state: 'open' } }))
      .mockResolvedValueOnce(reply(200, { instance: { state: 'close' } }));
    await expect(configured().logout('admin')).resolves.toEqual({
      state: 'close',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('logout traduce los errores de Evolution', async () => {
    fetchMock.mockResolvedValueOnce(reply(404, {}));
    await expect(configured().logout('x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    fetchMock.mockResolvedValueOnce(reply(403, {}));
    await expect(configured().logout('x')).rejects.toEqual(evolutionFailure);
    fetchMock
      .mockResolvedValueOnce(
        reply(500, { response: { message: ['Error: boom'] } }),
      )
      .mockResolvedValue(reply(200, { instance: { state: 'open' } }));
    await expect(configured().logout('x')).rejects.toMatchObject({
      status: 424,
      message: expect.stringContaining('Error: boom'),
    });
    await expect(
      new EvolutionApiService(config({})).logout('x'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('connect sin configurar → 503', async () => {
    await expect(
      new EvolutionApiService(config({})).connect('x'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('parseState', () => {
  it.each([
    [{ instance: { state: 'open' } }, 'open'],
    [{ state: 'connecting' }, 'connecting'],
    [{ instance: { state: 'close' } }, 'close'],
    [{ state: 'refused' }, 'close'],
    [{ foo: 1 }, 'unknown'],
    [null, 'unknown'],
  ])('%j → %s', (data, expected) => {
    expect(parseState(data as Record<string, unknown> | null)).toBe(expected);
  });
});
