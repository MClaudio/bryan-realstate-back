jest.mock('../files/files.service', () => ({ FilesService: class {} }));
jest.mock('../recommendations/recommendations-queue.service', () => ({
  RecommendationsQueueService: class {},
}));

import { BadRequestException } from '@nestjs/common';
import {
  IdentityKind,
  LeadStage,
  MessageDirection,
  Prisma,
} from '@prisma/client';
import { AgentToolsController } from './agent-tools.controller';
import { AgentToolsService } from './agent-tools.service';
import { BLOCK_START } from './client-profile';

const claims = {
  sub: 'conversation' as const,
  lid: 'lead-1',
  cid: 'conv-1',
  iat: 0,
  exp: 0,
};

const makeWorld = (
  over: {
    clientId?: string | null;
    message?: Record<string, unknown> | null;
    identity?: { kind: IdentityKind; externalId: string };
    existingClientByPhone?: { id: string } | null;
    properties?: Record<string, unknown>[];
    propertyId?: string | null;
    /** Mensajes del cliente en el turno (claims.mids). */
    turn?: { content: string | null; attachments?: unknown }[];
    channel?: string;
    /** Resumen de respaldo que redacta la IA cuando el agente no lo dio. */
    aiSummary?: string | null;
    /** La propiedad de interés del lead ya se vendió. */
    interestSold?: boolean;
    /** Propiedad vendida o en negociación (no ofertable). */
    unavailable?: object;
  } = {},
) => {
  const state = {
    lead: {
      id: 'lead-1',
      identityId: 'id-1',
      clientId: over.clientId ?? null,
      firstName: null as string | null,
      lastName: null as string | null,
      email: null as string | null,
      phone: null as string | null,
      profile: null as unknown,
      profileHash: null as string | null,
      contactPreferences: null as unknown,
      stage: LeadStage.NUEVO,
      propertyId: over.propertyId ?? (null as string | null),
      assignedUserId: 'user-1',
      identity: over.identity ?? {
        kind: IdentityKind.PHONE,
        externalId: '+593987654321',
      },
      client: over.clientId
        ? {
            id: over.clientId,
            firstName: 'Juan',
            lastName: '',
            email: null,
            phone: '+593987654321',
            notes: 'Nota del asesor.',
            interestDescription: 'Texto manual.',
            contactPreferences: null,
          }
        : (null as Record<string, unknown> | null),
      property: null,
    },
    createdClient: null as Record<string, unknown> | null,
    clientUpdate: null as Record<string, unknown> | null,
    leadUpdates: [] as Record<string, unknown>[],
  };
  const message =
    over.message === undefined
      ? {
          content:
            'busco terreno en Paute; entre semana en la tarde no me llamen',
          direction: MessageDirection.IN,
          conversation: { leadId: 'lead-1' },
        }
      : over.message;
  const prisma = {
    message: {
      findUnique: jest.fn(async () => message),
      findFirst: jest.fn(async () => ({
        content: '¿de qué junta es el agua?',
        conversation: { channel: over.channel ?? 'WHATSAPP_ASESOR' },
      })),
      findMany: jest.fn(async ({ where }: { where: { id?: unknown } }) =>
        where.id
          ? (over.turn ?? [])
          : [
              { senderType: 'CONTACT', content: 'hola', attachments: null },
              { senderType: 'BOT', content: 'Buenas tardes', attachments: null },
            ],
      ),
    },
    property: {
      findMany: jest.fn(async ({ take }: { take?: number } = {}) =>
        (over.properties ?? []).slice(0, take),
      ),
      count: jest.fn(async () => (over.properties ?? []).length),
      findFirst: jest.fn(async ({ where }: { where: { status?: unknown } }) =>
        typeof where.status === 'object'
          ? (over.unavailable ?? null)
          : ((over.properties ?? [])[0] ?? null),
      ),
    },
    city: {
      findMany: jest.fn(async () => [{ name: 'Gualaceo' }, { name: 'Cuenca' }]),
    },
    lead: {
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { OR: object[] };
          data: { propertyId: string };
        }) => {
          expect(where.OR).toEqual([
            { propertyId: null },
            { property: { status: 'Vendido' } },
          ]);
          if (state.lead.propertyId && !over.interestSold)
            return { count: 0 };
          state.lead.propertyId = data.propertyId;
          return { count: 1 };
        },
      ),
      findUnique: jest.fn(async () => state.lead),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        state.leadUpdates.push(data);
        if (typeof data.firstName === 'string')
          state.lead.firstName = data.firstName;
        if (typeof data.phone === 'string') state.lead.phone = data.phone;
        if (data.profileHash) {
          state.lead.profile = data.profile;
          state.lead.profileHash = data.profileHash as string;
        }
        return state.lead;
      }),
    },
    leadCaptureSettings: { findFirst: jest.fn(async () => null) },
    client: {
      findFirst: jest.fn(async () => over.existingClientByPhone ?? null),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        state.createdClient = data;
        return { id: 'client-new' };
      }),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        state.clientUpdate = data;
        return {};
      }),
    },
    contactIdentity: { update: jest.fn(async () => ({})) },
    conversation: { update: jest.fn(async () => ({})) },
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const recommendations = { enqueueClient: jest.fn(async () => undefined) };
  const core = {
    addEvent: jest.fn(async () => ({})),
    notifyOwnerOrAdmins: jest.fn(),
    notifyStageChange: jest.fn(async () => undefined),
    pauseLead: jest.fn(async () => true),
  };
  const noteAi = {
    summarize: jest.fn(async (..._: unknown[]) => over.aiSummary ?? null),
  };
  const service = new AgentToolsService(
    prisma as never,
    recommendations as never,
    core as never,
    undefined,
    noteAi as never,
  );
  return { service, state, prisma, recommendations, core, noteAi };
};

describe('AgentToolsService.saveLeadData', () => {
  it('rechaza datos sin un mensaje real del cliente como evidencia', async () => {
    const { service } = makeWorld({ message: null });
    await expect(
      service.saveLeadData(claims, {
        evidenceMessageId: 'x',
        interestFacts: [{ field: 'tipo', value: 'Terreno' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza evidencia de otro lead', async () => {
    const { service } = makeWorld({
      message: {
        content: 'hola',
        direction: MessageDirection.IN,
        conversation: { leadId: 'otro' },
      },
    });
    await expect(
      service.saveLeadData(claims, {
        evidenceMessageId: 'x',
        firstName: 'Ana',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('crea el Client con nombre + teléfono, con intereses en su bloque y restricción en notas', async () => {
    const { service, state, recommendations } = makeWorld();
    const res = await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      firstName: 'Juan',
      interestFacts: [
        { field: 'tipo', value: 'Terreno' },
        { field: 'zonas', value: ['Paute'] },
      ],
      contactRestriction: {
        text: 'no llamar en la tarde entre semana',
        preferences: {
          no_contact_windows: [
            { days: [1, 2, 3, 4, 5], from: '12:00', to: '19:00' },
          ],
        },
      },
    });
    expect(res).toMatchObject({ ok: true });
    expect(state.createdClient).toMatchObject({
      firstName: 'Juan',
      phone: '+593987654321',
    });
    expect(String(state.createdClient?.interestDescription)).toContain(
      BLOCK_START,
    );
    expect(String(state.createdClient?.notes)).toMatch(
      /\[Asistente .*\] Restricción de contacto: no llamar en la tarde entre semana/,
    );
    expect(recommendations.enqueueClient).toHaveBeenCalledWith('client-new');
    expect(state.leadUpdates.at(-1)).toMatchObject({
      stage: LeadStage.INTERESADO,
    });
  });

  it('al pasar a Interesado avisa el cambio de etapa (actor: el asistente)', async () => {
    const { service, core } = makeWorld();
    await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      interestFacts: [{ field: 'tipo', value: 'Terreno' }],
    });
    expect(core.notifyStageChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'lead-1' }),
      LeadStage.NUEVO,
      LeadStage.INTERESADO,
      null,
      expect.any(String),
    );
  });

  it('con Client existente: conserva el texto manual y agrega a las notas', async () => {
    const { service, state } = makeWorld({ clientId: 'client-1' });
    await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      interestFacts: [{ field: 'zonas', value: 'Paute' }],
      contactRestriction: { text: 'solo fines de semana' },
    });
    expect(String(state.clientUpdate?.interestDescription)).toMatch(
      /^Texto manual\./,
    );
    expect(String(state.clientUpdate?.notes)).toMatch(
      /^Nota del asesor\.\n\[Asistente/,
    );
  });

  it('el mismo dato dos veces no vuelve a disparar el recomendador', async () => {
    const { service, recommendations } = makeWorld({ clientId: 'client-1' });
    await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      interestFacts: [{ field: 'zonas', value: 'Paute' }],
    });
    await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      interestFacts: [{ field: 'zonas', value: 'Paute' }],
    });
    expect(recommendations.enqueueClient).toHaveBeenCalledTimes(1);
  });

  it('rechaza correos inválidos sin guardar', async () => {
    const { service, prisma } = makeWorld();
    const res = await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      email: 'juan@',
    });
    expect(res).toMatchObject({ ok: false, error: 'correo_invalido' });
    expect(prisma.lead.update).not.toHaveBeenCalled();
  });
});

describe('AgentToolsService: WhatsApp dado por Messenger/Instagram', () => {
  const messenger = {
    kind: IdentityKind.MESSENGER_PSID,
    externalId: '35971728779137764',
  };

  it('guarda el número como teléfono del cliente (no como interés) y ya no falta para agendar', async () => {
    const { service, state } = makeWorld({ identity: messenger });
    const res = await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      firstName: 'Martín',
      phone: '0978781341',
    });
    expect(state.createdClient).toMatchObject({
      firstName: 'Martín',
      phone: '+593978781341',
    });
    expect(res).toMatchObject({
      ok: true,
      faltan: [],
      guardado: { telefono_whatsapp: '+593978781341' },
    });
  });

  it('si ya existe un cliente con ese WhatsApp, lo vincula en lugar de duplicarlo', async () => {
    const { service, state, prisma } = makeWorld({
      identity: messenger,
      existingClientByPhone: { id: 'client-7' },
    });
    await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      firstName: 'Martín',
      phone: '+593 97 878 1341',
    });
    expect(prisma.client.create).not.toHaveBeenCalled();
    expect(state.leadUpdates.at(-1)).toMatchObject({
      client: { connect: { id: 'client-7' } },
    });
  });

  it('rechaza un número inválido sin guardar', async () => {
    const { service, prisma } = makeWorld({ identity: messenger });
    const res = await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      firstName: 'Martín',
      phone: '123',
    });
    expect(res).toMatchObject({ ok: false, error: 'telefono_invalido' });
    expect(prisma.lead.update).not.toHaveBeenCalled();
  });

  it('bookingCheck usa el teléfono del cliente cuando el chat es de Messenger', async () => {
    const { service, state } = makeWorld({ identity: messenger });
    state.lead.firstName = 'Martín';
    expect(await service.bookingCheck(claims)).toMatchObject({
      listo: false,
      faltan: ['telefono_whatsapp'],
    });
    state.lead.client = {
      id: 'c1',
      firstName: 'Martín',
      lastName: '',
      email: null,
      phone: '+593978781341',
    };
    expect(await service.bookingCheck(claims)).toMatchObject({
      listo: true,
      cliente: { telefono: '+593978781341' },
    });
  });
});

describe('AgentToolsService: la propiedad presentada queda como propiedad de interés', () => {
  const prop = (id: string, code: string) => ({
    id,
    code,
    propertyType: 'Terreno',
    referenceSector: 'Vicente Peña Reyes',
    landArea: 200,
    constructionArea: 150,
    price: 150000,
    hasBasicServices: true,
    basicServices: [],
    topography: 'Plana',
    zone: 'Urbana',
    cityTime: 1,
    publicShortDescription: null,
    publicLongDescription: null,
    locationUrl: null,
    city: { name: 'Gualaceo' },
    facebookUrl: null,
    tiktokUrl: null,
    _count: { files: 0 },
  });

  it('la búsqueda devuelve una sola propiedad: se guarda en el lead con su evento', async () => {
    const { service, state, core } = makeWorld({
      properties: [prop('p1', '01')],
    });
    await service.searchProperties(
      { tipo: 'terreno', canton: 'Gualaceo' },
      claims,
    );
    expect(state.lead.propertyId).toBe('p1');
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'propiedad_interes',
      { codigo: '01', por: 'busqueda' },
      'bot',
    );
  });

  it('con varias opciones no adivina', async () => {
    const { service, state } = makeWorld({
      properties: [prop('p1', '01'), prop('p2', '02')],
    });
    await service.searchProperties({ tipo: 'terreno' }, claims);
    expect(state.lead.propertyId).toBeNull();
  });

  it('la ficha pedida se guarda, pero no reemplaza una propiedad de interés que ya tenía', async () => {
    const fresh = makeWorld({ properties: [prop('p1', '01')] });
    await fresh.service.propertyDetail('01', claims);
    expect(fresh.state.lead.propertyId).toBe('p1');

    const withInterest = makeWorld({
      properties: [prop('p1', '01')],
      propertyId: 'p9',
    });
    await withInterest.service.propertyDetail('01', claims);
    expect(withInterest.state.lead.propertyId).toBe('p9');
    expect(withInterest.core.addEvent).not.toHaveBeenCalled();
  });

  it('la ficha dice cuántas fotos hay y si tiene video, sin enlaces del almacenamiento', async () => {
    const withMedia = {
      ...prop('p1', '01'),
      facebookUrl: 'https://www.facebook.com/reel/1',
      _count: { files: 7 },
    };
    const { service, prisma } = makeWorld({ properties: [withMedia] });
    const res = await service.propertyDetail('01');
    expect(res).toMatchObject({ cantidad_fotos: 7, tiene_video: true });
    expect(res).not.toHaveProperty('fotos');
    expect(JSON.stringify(res)).not.toContain('facebook.com');
    expect(prisma.property.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          _count: { select: { files: { where: { fileType: 'image' } } } },
        }),
      }),
    );
    const none = await makeWorld({
      properties: [
        { ...prop('p1', '01'), facebookUrl: 'x', _count: { files: 0 } },
      ],
    }).service.propertyDetail('01');
    expect(none).toMatchObject({ cantidad_fotos: 0, tiene_video: false });
  });

  it('si la propiedad de interés ya se vendió, la nueva la reemplaza', async () => {
    const { service, state } = makeWorld({
      properties: [prop('p1', '01')],
      propertyId: 'p9',
      interestSold: true,
    });
    await service.propertyDetail('01', claims);
    expect(state.lead.propertyId).toBe('p1');
  });

  it('vendida o en negociación: devuelve el estado, sin precio, descripción ni ubicación', async () => {
    const sold = { ...prop('p2', '02'), status: 'Vendido' };
    const res = await makeWorld({ unavailable: sold }).service.propertyDetail(
      '02',
      claims,
    );
    expect(res).toMatchObject({ encontrada: true, estado: 'vendida', canton: 'Gualaceo' });
    expect(JSON.stringify(res)).not.toContain('150000');
    expect(Object.keys(res).sort()).toEqual(
      ['canton', 'codigo', 'encontrada', 'estado', 'nota', 'sector', 'tipo'],
    );
    await expect(
      makeWorld({
        unavailable: { ...sold, status: 'Negociacion' },
      }).service.propertyDetail('02'),
    ).resolves.toMatchObject({ estado: 'en_negociacion' });
  });
});

describe('AgentToolsService.searchProperties: el cliente nombra un sector', () => {
  const prop = (n: number, sector: string, over: Record<string, unknown> = {}) => ({
    id: `p${n}`,
    code: `C-${n}`,
    status: 'Nuevo',
    propertyType: 'Casa',
    referenceSector: sector,
    landArea: 200,
    constructionArea: 150,
    price: 100000,
    hasBasicServices: false,
    basicServices: [],
    topography: 'Plano',
    zone: 'Rural',
    cityTime: 5,
    publicShortDescription: null,
    publicLongDescription: null,
    locationUrl: null,
    city: { name: 'Gualaceo' },
    ...over,
  });
  const bullcay = prop(99, 'Sector Bullcay el Carmen', {
    status: 'Vendido',
    price: 245000,
    publicShortDescription: 'Casa en venta en Sector Bullcay el Carmen. Precio: $245.000.',
  });
  const others = ['Quimzhi', 'Yucacay', 'Posadas del Sol', 'Coliseo', 'Capilla', 'Certag'].map(
    (s, i) => prop(i + 1, s),
  );

  it.each(['bullcay', 'Bulcay', 'Bullcay el Carmen'])(
    'vendida: "%s" devuelve el estado, sin precio ni descripción, y no queda como interés',
    async (sector) => {
      const { service, state } = makeWorld({ properties: [...others, bullcay] });
      const res = await service.searchProperties(
        { sector, tipo: 'casa', canton: 'Gualaceo', precioMax: 0 },
        claims,
      );
      expect(res.propiedades).toEqual([]);
      expect(res.no_disponibles).toEqual([
        {
          estado: 'vendida',
          codigo: 'C-99',
          tipo: 'Casa',
          canton: 'Gualaceo',
          sector: 'Sector Bullcay el Carmen',
        },
      ]);
      expect(JSON.stringify(res)).not.toMatch(/245\.?000/);
      expect(state.lead.propertyId).toBeNull();
    },
  );

  it('disponible fuera de las 5 más recientes: aparece y queda como propiedad de interés', async () => {
    const { service, state } = makeWorld({ properties: others });
    const res = await service.searchProperties({ sector: 'Certag' }, claims);
    expect(res.propiedades.map((p) => p.codigo)).toEqual(['C-6']);
    expect(state.lead.propertyId).toBe('p6');
  });

  it('una vendida y otra en venta: presenta directo solo la que está en venta y queda como interés', async () => {
    const { service, state } = makeWorld({
      properties: [bullcay, prop(7, 'Bullcay')],
    });
    const res = await service.searchProperties({ sector: 'Bullcay', tipo: 'casa' }, claims);
    expect(res.propiedades.map((p) => p.codigo)).toEqual(['C-7']);
    expect(res.no_disponibles?.map((p) => p.codigo)).toEqual(['C-99']);
    expect(res.nota).toContain('da su información directamente');
    expect(res.nota).toContain('Habla solo de las que están en venta');
    expect(state.lead.propertyId).toBe('p7');
  });

  it('una sola en venta: da su información sin preguntar si se refiere a esa', async () => {
    const { service } = makeWorld({ properties: others });
    const res = await service.searchProperties({ sector: 'Certag' });
    expect(res.nota).toContain('da su información directamente');
    expect(res.nota).toContain('sin preguntar si se refiere a ella');
  });

  it('varias en venta: da la información de todas y no adivina cuál le interesa', async () => {
    const { service, state } = makeWorld({
      properties: [prop(1, 'Certag'), prop(2, 'Certag')],
    });
    const res = await service.searchProperties({ sector: 'Certag' }, claims);
    expect(res.propiedades).toHaveLength(2);
    expect(res.nota).toContain(
      'da la información de todas las de "propiedades"',
    );
    expect(state.lead.propertyId).toBeNull();
  });

  it('solo vendidas: lo dice directo, sin preguntar si se refiere a esa', async () => {
    const { service } = makeWorld({ properties: [bullcay] });
    const res = await service.searchProperties({ sector: 'Bullcay' });
    expect(res.nota).toContain('Ninguna de ese lugar está en venta');
    expect(res.nota).toContain('sin preguntar si se refiere a ella');
    expect(res.nota).not.toContain('Habla solo de las que están en venta');
  });

  it('por cantón también da la información directamente: una o varias', async () => {
    const one = await makeWorld({
      properties: [prop(1, 'Certag')],
    }).service.searchProperties({ canton: 'Gualaceo' });
    expect(one.nota).toContain('da su información directamente');
    const many = await makeWorld({
      properties: others,
    }).service.searchProperties({ canton: 'Gualaceo' });
    expect(many.nota).toContain(
      'da la información de todas las de "propiedades"',
    );
  });

  it('"más económicas": de menor a mayor precio, por cantón y por sector', async () => {
    const canton = makeWorld({ properties: others });
    await canton.service.searchProperties({
      canton: 'Gualaceo',
      orden: 'precio',
    });
    expect(canton.prisma.property.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: [{ price: 'asc' }] }),
    );
    const sector = makeWorld({ properties: others });
    await sector.service.searchProperties({
      sector: 'Certag',
      orden: 'precio',
    });
    expect(sector.prisma.property.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: [{ price: 'asc' }] }),
    );
  });

  it('tipo y precio son preferencias: si no se cumplen, devuelve la del sector y lo avisa', async () => {
    const { service, state } = makeWorld({ properties: others });
    const res = await service.searchProperties(
      { sector: 'Certag', tipo: 'terreno', precioMax: 50000 },
      claims,
    );
    expect(res.propiedades.map((p) => p.codigo)).toEqual(['C-6']);
    expect(res.nota).toContain('tipo');
    expect(res.nota).toContain('presupuesto');
    expect(state.lead.propertyId).toBeNull();
  });

  it('"casa" también encuentra una de tipo "Casa y terreno"', async () => {
    const { service } = makeWorld({
      properties: [
        prop(1, 'Certag', { propertyType: 'Casa_y_terreno' }),
        prop(2, 'Certag', { propertyType: 'Terreno' }),
      ],
    });
    const res = await service.searchProperties({ sector: 'Certag', tipo: 'casa' });
    expect(res.propiedades.map((p) => p.codigo)).toEqual(['C-1']);
  });

  it('coincidencia parcial: pide confirmarla y no queda como interés', async () => {
    const { service, state } = makeWorld({ properties: others });
    const res = await service.searchProperties({ sector: 'Certag Alto' }, claims);
    expect(res.propiedades).toHaveLength(1);
    expect(res.nota).toContain('confírmalo');
    expect(state.lead.propertyId).toBeNull();
  });

  it('sin coincidencia: listas vacías y pide una referencia', async () => {
    const { service } = makeWorld({ properties: others });
    const res = await service.searchProperties({ sector: 'Pucaloma' }, claims);
    expect(res).toMatchObject({ total: 0, propiedades: [], no_disponibles: [] });
    expect(res.nota).toContain('referencia');
  });

  it('solo consulta ofertables, vendidas o en negociación (nunca en validación ni ocultas sin vender)', async () => {
    const { service, prisma } = makeWorld({ properties: others });
    await service.searchProperties({ sector: 'Certag' });
    expect(prisma.property.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { isPublic: true, isActive: true, deletedAt: null, botEnabled: true, status: 'Nuevo' },
            { deletedAt: null, botEnabled: true, status: { in: ['Vendido', 'Negociacion'] } },
          ],
        },
      }),
    );
  });

  it('el modelo puso el sector en "canton": se busca como lugar', async () => {
    const { service, prisma } = makeWorld({ properties: [bullcay] });
    prisma.property.findMany.mockResolvedValueOnce([]);
    prisma.property.count.mockResolvedValueOnce(0);
    const res = await service.searchProperties({ canton: 'Bullcay' });
    expect(res.no_disponibles).toHaveLength(1);
  });

  it('un cantón real sin resultados no se busca como lugar', async () => {
    const { service, prisma } = makeWorld({ properties: [] });
    const res = await service.searchProperties({ canton: 'Cuenca' });
    expect(res.total).toBe(0);
    expect(prisma.property.findMany).toHaveBeenCalledTimes(1);
  });

  it('si en "sector" solo viene el cantón, busca por cantón', async () => {
    const { service, prisma } = makeWorld({ properties: others });
    await service.searchProperties({ sector: 'Gualaceo' });
    expect(prisma.property.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          city: { name: { contains: 'Gualaceo', mode: 'insensitive' } },
        }),
      }),
    );
  });

  it('sin sector y con más de 5: total real y aviso de que hay más', async () => {
    const { service } = makeWorld({ properties: others });
    const res = await service.searchProperties({ tipo: 'casa' });
    expect(res).toMatchObject({ total: 6, mostradas: 5 });
    expect(res.nota).toContain('Hay más');
    expect(res.nota).not.toContain('confirmado');
  });
});

describe('AgentToolsService: nombre y WhatsApp en dos mensajes (Messenger/Instagram)', () => {
  const messenger = {
    kind: IdentityKind.MESSENGER_PSID,
    externalId: '35971728779137764',
  };

  it('el número llega antes que el nombre: se guarda en el lead y no se pierde', async () => {
    const { service, state, prisma } = makeWorld({ identity: messenger });
    const res = await service.saveLeadData(claims, {
      evidenceMessageId: 'm2',
      phone: '0978781341',
    });
    expect(state.lead.phone).toBe('+593978781341');
    expect(prisma.client.create).not.toHaveBeenCalled();
    expect(res).toMatchObject({
      ok: true,
      faltan: ['nombre'],
      guardado: { telefono_whatsapp: '+593978781341' },
    });
  });

  it('después llega el nombre: se crea el cliente con el número que ya estaba guardado', async () => {
    const { service, state } = makeWorld({ identity: messenger });
    await service.saveLeadData(claims, {
      evidenceMessageId: 'm2',
      phone: '0978781341',
    });
    const res = await service.saveLeadData(claims, {
      evidenceMessageId: 'm1',
      firstName: 'Claudio',
    });
    expect(state.createdClient).toMatchObject({
      firstName: 'Claudio',
      phone: '+593978781341',
    });
    expect(res).toMatchObject({ ok: true, faltan: [] });
  });

  it('las dos llamadas a la vez (como hizo el agente): bookingCheck queda listo con nombre y número', async () => {
    const { service, state } = makeWorld({ identity: messenger });
    await Promise.all([
      service.saveLeadData(claims, {
        evidenceMessageId: 'm1',
        firstName: 'Claudio',
      }),
      service.saveLeadData(claims, {
        evidenceMessageId: 'm2',
        phone: '0978781341',
      }),
    ]);
    expect(state.lead).toMatchObject({
      firstName: 'Claudio',
      phone: '+593978781341',
    });
    expect(await service.bookingCheck(claims)).toMatchObject({
      listo: true,
      cliente: { telefono: '+593978781341' },
    });
  });
});

describe('AgentToolsService.handoff', () => {
  it('traspaso por respuesta bloqueada: la nota interna y el aviso llevan el motivo real', async () => {
    const { service, core } = makeWorld();
    const res = await service.handoff(
      claims,
      'El asistente no pudo responder con datos confirmados (validador)',
      {
        reason: 'La respuesta del asistente no se envió: cita dada por hecha.',
        reply: 'Tu visita quedó agendada.',
      },
    );
    expect(res.nota_interna).toContain(
      '⛔ La respuesta del asistente no se envió: cita dada por hecha.',
    );
    expect(res.nota_interna).toContain(
      'El asistente quería responder: «Tu visita quedó agendada.»',
    );
    expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
      'user-1',
      'El asistente necesita que revises una conversación',
      expect.stringContaining('cita dada por hecha'),
      expect.anything(),
      { push: true },
    );
  });

  it('avisa pero NO pausa al asistente: sigue atendiendo hasta que responda un asesor', async () => {
    const { service, prisma } = makeWorld();
    const res = await service.handoff(claims, 'queja');
    const writes = JSON.stringify(
      Object.values(prisma).flatMap((model) =>
        Object.values(model as object).flatMap(
          (fn) => (fn as jest.Mock).mock?.calls ?? [],
        ),
      ),
    );
    expect(writes).not.toContain('botPaused');
    expect(res.nota_interna).toContain('El asistente sigue activo');
  });

  it('quiere vender: deja al asistente en espera y la nota lo dice en la primera línea', async () => {
    const { service, core } = makeWorld();
    const res = await service.handoff(
      { ...claims, mids: ['m1'] },
      'vende un terreno en Bullcay, Gualaceo, 500 m²',
      undefined,
      true,
      'quiere_vender',
    );
    expect(core.pauseLead).toHaveBeenCalledWith('lead-1', 'quiere_vender');
    const [first, second] = res.nota_interna.split('\n');
    expect(first).toContain('QUIERE VENDER');
    expect(second).toContain('vende un terreno en Bullcay, Gualaceo, 500 m²');
    expect(res.nota_interna).toContain('en espera');
    expect(res.nota_interna).not.toContain('El asistente sigue activo');
    expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
      'user-1',
      'Cliente quiere vender su propiedad',
      expect.stringContaining('Bullcay'),
      expect.anything(),
      { push: true },
    );
  });

  it('oferta concreta: pausa al asistente, no responde y el asesor recibe el valor y la propiedad', async () => {
    const { service, core } = makeWorld({
      turn: [{ content: 'le doy 70.000 de contado' }],
    });
    const res = await service.handoff(
      { ...claims, mids: ['m1'] },
      'oferta de $70.000 de contado por la casa en Certag',
      undefined,
      false,
      'oferta_concreta',
    );
    expect(res.sinRespuesta).toBe(true);
    expect(core.pauseLead).toHaveBeenCalledWith('lead-1', 'oferta_concreta');
    expect(res.nota_interna.split('\n')[0]).toContain('OFERTA CONCRETA');
    expect(res.nota_interna).toContain(
      'oferta de $70.000 de contado por la casa en Certag',
    );
    expect(res.nota_interna).toContain('«le doy 70.000 de contado»');
    expect(res.nota_interna).toContain('en espera');
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'traspaso',
      expect.objectContaining({
        oferta: true,
        pregunta: 'le doy 70.000 de contado',
      }),
      'bot',
    );
    expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
      'user-1',
      'Cliente hizo una oferta',
      expect.stringContaining('$70.000'),
      expect.anything(),
      { push: true },
    );
  });

  it('los demás traspasos no lo dejan en espera', async () => {
    const { service, core } = makeWorld();
    await service.handoff(claims, 'junta de agua', undefined, true);
    expect(core.pauseLead).not.toHaveBeenCalled();
  });

  it('con dato sensible no copia la respuesta', async () => {
    const { service } = makeWorld();
    const res = await service.handoff(claims, 'x', {
      reason: 'contenía un dato sensible (jwt).',
      reply: null,
    });
    expect(res.nota_interna).not.toContain('quería responder');
  });

  it('traspaso normal (el cliente pide un asesor): como siempre', async () => {
    const { service, core } = makeWorld();
    const res = await service.handoff(claims, 'quiere negociar el precio');
    expect(res.nota_interna).toContain('motivo: quiere negociar el precio');
    expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
      'user-1',
      'Cliente pide hablar con un asesor',
      expect.any(String),
      expect.anything(),
      { push: true },
    );
  });

  it('sin respuesta al cliente: queda como pendiente de responder, con la pregunta exacta', async () => {
    const { service, core } = makeWorld();
    const res = await service.handoff(
      { ...claims, mids: ['m1', 'm2'] },
      'junta de agua',
      undefined,
      true,
    );
    // Los mensajes del turno quedan anotados, para no volver a presentárselos al asistente.
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'traspaso',
      expect.objectContaining({ sinRespuesta: true, mensajes: ['m1', 'm2'] }),
      'bot',
    );
    expect(res.nota_interna).toContain('PENDIENTE DE RESPONDER');
    expect(res.nota_interna).toContain('«¿de qué junta es el agua?»');
    expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
      'user-1',
      'Cliente pendiente de responder',
      expect.stringContaining('¿de qué junta es el agua?'),
      expect.anything(),
      { push: true },
    );
  });

  describe('resumen e imágenes en la nota', () => {
    const turn = { ...claims, mids: ['m1', 'm2'] };
    const photo = {
      content: '[image]',
      attachments: [
        {
          type: 'image',
          kind: 'captura',
          description: 'Captura de un terreno en Bullcay.',
        },
      ],
    };

    it('lleva el resumen del agente, lo guarda en el historial y no llama a la IA', async () => {
      const { service, core, noteAi } = makeWorld();
      const res = await service.handoff(
        turn,
        'quiere hablar con Bryan',
        undefined,
        false,
        null,
        'Busca terreno en Paute y quiere negociar en persona.',
      );
      expect(res.nota_interna).toContain(
        'Resumen: Busca terreno en Paute y quiere negociar en persona.',
      );
      expect(noteAi.summarize).not.toHaveBeenCalled();
      expect(core.addEvent).toHaveBeenCalledWith('lead-1', 'traspaso', expect.objectContaining({ resumen: 'Busca terreno en Paute y quiere negociar en persona.' }), 'bot');
      expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith('user-1', expect.any(String), expect.stringContaining('Busca terreno en Paute'), expect.anything(), { push: true });
    });

    it('sin resumen del agente lo redacta la IA; si tampoco puede, quedan el motivo y los mensajes', async () => {
      const ok = makeWorld({ aiSummary: 'Quiere saber el precio.' });
      expect((await ok.service.handoff(turn, 'x motivo')).nota_interna).toContain('Resumen: Quiere saber el precio.');
      const down = makeWorld({ turn: [{ content: 'cuánto cuesta?' }] });
      const note = (await down.service.handoff(turn, 'x motivo')).nota_interna;
      expect(note).not.toContain('Resumen:');
      expect(note).toContain('x motivo');
      expect(note).toContain('«cuánto cuesta?»');
    });

    it('muestra todos los mensajes del turno, no solo el último', async () => {
      const { service } = makeWorld({ turn: [{ content: 'llega vehículo?' }, { content: 'gracias' }] });
      const { nota_interna } = await service.handoff(turn, 'dato que no consta');
      expect(nota_interna).toContain('Mensajes del cliente: «llega vehículo?» · «gracias»');
    });

    it('imagen: describe qué es y dónde verla según la línea', async () => {
      const asesor = await makeWorld({ turn: [photo, { content: 'sigue disponible?' }] }).service.handoff(turn, 'envió una imagen');
      expect(asesor.nota_interna).toContain('🖼️ Imagen: Captura de un terreno en Bullcay.');
      expect(asesor.nota_interna).toContain('WhatsApp del asesor');
      expect(asesor.nota_interna).not.toContain('[image]');
      const empresa = await makeWorld({ channel: 'WHATSAPP_EMPRESA', turn: [photo] }).service.handoff(turn, 'envió una imagen');
      expect(empresa.nota_interna).toContain('Véala en este chat');
    });

    it('un documento también pasa a una persona, con un mensaje breve al cliente', async () => {
      const pdf = { content: '[file]', attachments: [{ type: 'file' }] };
      const { service } = makeWorld({ turn: [pdf] });
      expect(await service.turnHasImages(turn)).toBe(true);
      const res = await service.handoff(
        turn,
        'envió documentos para el crédito',
        undefined,
        true,
      );
      expect(res.sinRespuesta).toBe(false);
      expect(res.nota_interna).toContain('📎 Archivo');
      expect(res.nota_interna).not.toContain('[file]');
    });

    it('imagen que no se pudo describir: la nota igual avisa', async () => {
      const { service } = makeWorld({ turn: [{ content: '[image]', attachments: [{ type: 'image' }] }] });
      expect((await service.handoff(turn, 'x motivo')).nota_interna).toContain('no se pudo describir');
    });

    it('con imagen nunca queda sin respuesta: el cliente recibe un mensaje breve', async () => {
      const { service, core } = makeWorld({ turn: [photo] });
      const res = await service.handoff(turn, 'x motivo', undefined, true);
      expect(res.sinRespuesta).toBe(false);
      expect(res.nota_interna).not.toContain('PENDIENTE DE RESPONDER');
      expect(core.addEvent).toHaveBeenCalledWith('lead-1', 'traspaso', expect.not.objectContaining({ sinRespuesta: true }), 'bot');
    });

    it('quien quiere vender y manda una foto sigue en espera, sin respuesta', async () => {
      const { service } = makeWorld({ turn: [photo] });
      const res = await service.handoff(
        turn,
        'vende un terreno',
        undefined,
        true,
        'quiere_vender',
      );
      expect(res.sinRespuesta).toBe(true);
      expect(res.nota_interna.split('\n')[0]).toContain('QUIERE VENDER');
      expect(res.nota_interna).toContain('🖼️ Imagen');
    });

    it('una publicación nuestra identificada o un sticker no cuentan como imagen', async () => {
      for (const attachments of [
        [{ type: 'image' }, { type: 'publicacion', propertyId: 'p1' }],
        [{ type: 'image', kind: 'sticker' }],
      ]) {
        const { service } = makeWorld({ turn: [{ content: 'hola', attachments }] });
        expect(await service.turnHasImages(turn)).toBe(false);
      }
    });
  });

  it('pide un número: sin aviso entregado no se comparte', async () => {
    const { service, prisma, core } = makeWorld();
    (prisma as any).configuration = { findFirst: jest.fn().mockResolvedValue({ phone: '0999999999' }) };
    (core as any).notifyOwnerOrAdmins = jest.fn().mockResolvedValue(false);
    const res = await service.notifyAdvisor(claims, 'quiere llamar');
    expect(res.ok).toBe(false);
    expect(res).not.toHaveProperty('telefono');
    expect(prisma.conversation.update).not.toHaveBeenCalled();
  });

  it('pide un número: con el aviso entregado comparte el Teléfono Principal', async () => {
    const { service, prisma, core } = makeWorld();
    (prisma as any).configuration = { findFirst: jest.fn().mockResolvedValue({ phone: '0999999999' }) };
    (core as any).notifyOwnerOrAdmins = jest.fn().mockResolvedValue(true);
    await expect(service.notifyAdvisor(claims, 'quiere llamar')).resolves.toEqual({
      ok: true,
      telefono: '0999999999',
    });
  });
});

describe('AgentToolsService.companyInfo', () => {
  const faq = [
    {
      topic: 'otros',
      question: '¿Cuál es la comisión?',
      answer: 'Trabajamos con una comisión del 3% sobre el valor final de venta.',
    },
    {
      topic: 'pagos',
      question: '¿Hay opción de crédito hipotecario?',
      answer: 'Podemos orientarle para un crédito hipotecario.',
    },
  ];
  const creditFindMany = jest.fn();
  const world = (institutions: object[] = []) => {
    const { service, prisma } = makeWorld();
    creditFindMany.mockReset().mockResolvedValue(institutions);
    Object.assign(prisma, {
      configuration: { findFirst: jest.fn(async () => null) },
      creditInstitution: { findMany: creditFindMany },
      companyFaq: {
        findMany: jest.fn(
          async ({ where }: { where: { topic?: string; isActive: boolean } }) => {
            expect(where.isActive).toBe(true);
            return faq.filter((f) => !where.topic || f.topic === where.topic);
          },
        ),
      },
    });
    return new AgentToolsController(
      service,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
    );
  };

  // El agente inventa el tema ("comisión", "venta"…) o elige otro: la respuesta nunca debe perderse por eso.
  it.each(['comisión', 'pagos', 'otros', '', undefined])(
    'con tema %p siempre entrega la comisión publicada',
    async (tema) => {
      const res = await world().company({ conversationToken: 't', tema });
      expect(JSON.stringify(res.preguntas_frecuentes)).toContain('3%');
    },
  );

  it('entrega las instituciones de crédito activas con su tasa y condiciones', async () => {
    const res = await world([
      {
        name: 'Cooperativa A',
        interestRate: new Prisma.Decimal('9.50'),
        financingPercent: new Prisma.Decimal('70.00'),
        conditions: 'Hasta 15 años plazo.',
      },
      {
        name: 'Banco B',
        interestRate: null,
        financingPercent: null,
        conditions: null,
      },
    ]).company({ conversationToken: 't' });
    expect(res.instituciones_credito).toEqual([
      {
        nombre: 'Cooperativa A',
        tasa_interes_anual: '9,5%',
        financia_hasta: '70% del valor que determine el perito en el avalúo',
        capital_propio_desde: '30%',
        condiciones: 'Hasta 15 años plazo.',
      },
      {
        nombre: 'Banco B',
        tasa_interes_anual: null,
        financia_hasta: null,
        capital_propio_desde: null,
        condiciones: null,
      },
    ]);
    expect(creditFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
    );
  });

  it('sin instituciones cargadas entrega la lista vacía', async () => {
    const res = await world().company({ conversationToken: 't' });
    expect(res.instituciones_credito).toEqual([]);
  });
});

describe('AgentToolsService.scheduleFollowup', () => {
  const ec = (iso: string) => new Date(`${iso}-05:00`);
  const NOW = ec('2026-12-29T16:00:00'); // martes
  const EVIDENCE = '11111111-1111-4111-8111-111111111111';
  const make = (
    over: { lid?: string; settings?: Record<string, unknown> } = {},
  ) => {
    const prisma = {
      message: {
        findUnique: jest.fn(async () => ({
          content: 'mañana le aviso',
          direction: 'IN',
          conversation: { leadId: over.lid ?? 'lead-1' },
        })),
      },
      lead: {
        findUnique: jest.fn(async () => ({
          id: 'lead-1',
          client: null,
          contactPreferences: null,
        })),
        update: jest.fn(async () => ({})),
      },
      leadCaptureSettings: {
        findFirst: jest.fn(async () => ({
          alertsSendHours: null,
          nonWorkingDays: [],
          ...over.settings,
        })),
      },
    };
    const core = { addEvent: jest.fn(async () => ({})) };
    const service = new AgentToolsService(
      prisma as never,
      {} as never,
      core as never,
    );
    const claims = {
      sub: 'conversation' as const,
      lid: 'lead-1',
      cid: 'conv-1',
      mids: [],
      iat: 0,
      exp: 0,
    };
    return {
      prisma,
      core,
      run: (fecha: string) =>
        service.scheduleFollowup(
          claims,
          { fecha, evidenceMessageId: EVIDENCE },
          NOW,
        ),
    };
  };

  it('guarda el día que dijo el cliente, a la primera hora de envío', async () => {
    const { run, prisma, core } = make();
    await expect(run('2026-12-30')).resolves.toMatchObject({
      ok: true,
      dia: 'mañana',
    });
    const at = ec('2026-12-30T09:00:00');
    expect(prisma.lead.update).toHaveBeenCalledWith({
      where: { id: 'lead-1' },
      data: { agreedFollowupAt: at },
    });
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'seguimiento_acordado',
      { para: at.toISOString(), evidencia: EVIDENCE },
      'bot',
    );
  });

  it('un domingo o feriado pasa al siguiente día de atención y lo dice', async () => {
    const { run } = make({
      settings: { nonWorkingDays: [new Date('2027-01-04T00:00:00Z')] },
    });
    await expect(run('2027-01-03')).resolves.toMatchObject({
      ok: true,
      dia: 'la próxima semana el día martes',
    });
  });

  it('hoy, una fecha pasada, inexistente o a más de 60 días: no agenda nada', async () => {
    const { run, prisma } = make();
    for (const fecha of [
      '2026-12-29',
      '2026-12-01',
      '2027-02-31',
      '2027-03-15',
    ])
      await expect(run(fecha)).resolves.toMatchObject({ ok: false });
    expect(prisma.lead.update).not.toHaveBeenCalled();
  });

  it('solo con un mensaje real de este cliente', async () => {
    await expect(
      make({ lid: 'otro' }).run('2026-12-30'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
