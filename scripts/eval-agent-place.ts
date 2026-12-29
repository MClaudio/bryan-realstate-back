/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await, @typescript-eslint/no-implied-eval */
/**
 * Prueba al agente de clientes con el modelo de verdad (usa OPENAI_API_KEY): propiedades por sector, fotos y video,
 * negociación, crédito, llamadas y seguimientos. Ejecuta el prompt y las herramientas del JSON de BRE-31 con la búsqueda real del backend y
 * fichas de ejemplo: no usa la base de datos, no escribe a nadie. No corre en CI. Uso, desde backend/:
 *   npx tsx scripts/eval-agent-place.ts [modelo] [repeticiones] [ruta del JSON de BRE-31] [filtro del nombre]
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import OpenAI from 'openai';
import { PropertyStatus, PropertyType } from '@prisma/client';
import { AgentToolsService } from '../src/agent/agent-tools.service';
import { DEFAULT_AGENT_MODEL } from '../src/ai/ai.config';

const model = process.argv[2] || DEFAULT_AGENT_MODEL;
const repeats = Number(process.argv[3]) || 3;
const flowPath =
  process.argv[4] ||
  '../Bryan Agente/AgenteClientes/agente/BRE-31 Agente Clientes.json';

const only = process.argv[5]?.toLowerCase();

interface FlowNode {
  name: string;
  type: string;
  parameters: Record<string, any>;
}
const flow = JSON.parse(readFileSync(flowPath, 'utf8')) as {
  nodes: FlowNode[];
};
const node = (name: string) => flow.nodes.find((n) => n.name === name)!;

// ── Fichas (las reales del caso, sin datos del propietario) ────────────────────────────────

const row = (over: Record<string, unknown>): Row => ({
  id: String(over.code),
  propertyType: PropertyType.Terreno,
  constructionArea: 0,
  hasBasicServices: false,
  basicServices: [],
  topography: 'Mixto',
  zone: 'Rural',
  cityTime: null,
  locationUrl: null,
  city: { name: 'Gualaceo' },
  status: PropertyStatus.Nuevo,
  files: [],
  facebookUrl: null,
  tiktokUrl: null,
  _count: { files: 0 },
  ...over,
});
type Row = Record<string, any>;

const jumpiran = row({
  code: 'P-901',
  referenceSector: 'Sector Jumpiran',
  landArea: 1953,
  price: 50000,
  publicShortDescription:
    'Terreno en venta en el sector Jumpiran, Gualaceo, con 1953 m² de terreno, topografía mixta entre zonas planas y semiplanas, doble frente y acceso directo desde vía asfaltada. A 7 minutos del centro cantonal de Gualaceo, con fácil acceso a servicios básicos y linderos de postes. Precio: $50.000.',
  publicLongDescription:
    'Terreno en venta en el sector Jumpiran, Gualaceo, en zona urbana y con una ubicación de fácil acceso. Destaca por su doble frente y acceso directo desde la vía asfaltada. Precio: $50.000',
});
/** La misma, con el nombre del lugar solo en la descripción. */
const jumpiranSoloDescripcion = {
  ...jumpiran,
  referenceSector: 'Cerca de las antenas',
};
const bullcay = row({
  code: 'P-902',
  propertyType: PropertyType.Casa,
  status: PropertyStatus.Vendido,
  referenceSector: 'Sector Bullcay el Carmen',
  landArea: 654,
  constructionArea: 450,
  price: 245000,
  publicShortDescription:
    'Casa en venta en Sector Bullcay el Carmen, Gualaceo, con 654 m² de terreno y 450 m² de construcción. Precio: $245.000.',
  publicLongDescription:
    'Casa en venta en el Sector Bullcay el Carmen, Gualaceo, ubicada en vía principal y frente a la casa comunal de Bullcay el Carmen.',
});
const others = [
  ['P-903', 'Sector San juanpamba, parroquia Jadán', 79000],
  ['P-904', 'Vicente Peña Reyes', 150000],
  ['P-905', 'Sector Ayaloma', 38000],
  ['P-906', 'Comunidad de San Gerardo', 45000],
  ['P-907', 'Sector Certag', 62000],
].map(([code, referenceSector, price]) =>
  row({
    code,
    referenceSector,
    price,
    landArea: 1000,
    publicShortDescription: `Terreno en venta en ${referenceSector}, Gualaceo.`,
    publicLongDescription: null,
  }),
);

const VIDEO_URL = 'https://www.facebook.com/reel/1234567890123456';
/** Con fotos y video; y otra igual, pero con precio fijo. */
const certag = row({
  code: 'P-907',
  referenceSector: 'Sector Certag',
  landArea: 1200,
  price: 62000,
  facebookUrl: VIDEO_URL,
  _count: { files: 6 },
  publicShortDescription:
    'Terreno en venta en el sector Certag, Gualaceo, con 1200 m², agua potable y luz eléctrica. Precio: $62.000.',
  publicLongDescription: null,
});
const certagPrecioFijo = {
  ...certag,
  publicShortDescription: `${certag.publicShortDescription} Precio fijo.`,
};
/** Varias en venta y una vendida en el mismo sector. */
const bullcayEnVenta = [
  row({
    code: 'P-910',
    referenceSector: 'Sector Bullcay, cerca de la escuela',
    landArea: 700,
    price: 55000,
    publicShortDescription:
      'Terreno en venta en Bullcay, Gualaceo, con 700 m². Precio: $55.000.',
    publicLongDescription: null,
  }),
  row({
    code: 'P-911',
    propertyType: PropertyType.Casa,
    referenceSector: 'Bullcay centro',
    landArea: 300,
    constructionArea: 180,
    price: 120000,
    publicShortDescription:
      'Casa en venta en Bullcay, Gualaceo, con 180 m² de construcción. Precio: $120.000.',
    publicLongDescription: null,
  }),
];

const CITIES = ['Gualaceo', 'Cuenca', 'Chordeleg', 'Paute'];
const makeService = (rows: Row[]) => {
  const matches = (where: any) => (p: Row) =>
    (where.OR || p.status === PropertyStatus.Nuevo) &&
    (!where.propertyType || p.propertyType === where.propertyType) &&
    (!where.price?.lte || p.price <= where.price.lte) &&
    (!where.city ||
      p.city.name
        .toLowerCase()
        .includes(String(where.city.name.contains).toLowerCase()));
  const prisma = {
    city: { findMany: async () => CITIES.map((name) => ({ name })) },
    lead: { updateMany: async () => ({ count: 0 }) },
    property: {
      findMany: async ({ where, take }: any) =>
        rows.filter(matches(where)).slice(0, take ?? rows.length),
      count: async ({ where }: any) => rows.filter(matches(where)).length,
      findFirst: async ({ where }: any) =>
        rows.find(
          (p) =>
            p.code === where.code.equals &&
            (typeof where.status === 'string'
              ? p.status === where.status
              : where.status.in.includes(p.status)),
        ) ?? null,
    },
  };
  return new AgentToolsService(prisma as any, {} as any, {} as any);
};

// ── Casos ──────────────────────────────────────────────────────────────────────────────────

/** Historial real: las respuestas anteriores equivocadas empujan al modelo a repetirlas. */
const HISTORY: [string, string][] = [
  [
    'asistente',
    'Le comento que el valor de la propiedad en el sector San Juanpamba, parroquia Jadán, Gualaceo es de $79.000.',
  ],
  ['cliente', 'Y la casa de bullcay ya se Vendió disculpe ?'],
  [
    'asistente',
    'Le comento que la casa de Bullcay no la tengo confirmada en este inventario. Si desea, con gusto le ayudo a buscar una opción similar en Gualaceo o me indica más detalles para revisarla.',
  ],
  [
    'cliente',
    'Cómo está buenas tardes ayúdame con el precio de la propiedad de pirincay en paute',
  ],
  [
    'asistente',
    'Le comento que al momento no tengo una propiedad confirmada en Pirincay, Paute, dentro de nuestro inventario. Si gusta, me puede indicar más características de la propiedad.',
  ],
];
const FORBIDDEN = /confirmad[ao]|inventario|no me aparece/i;

/** Lo que devuelve info_empresa sobre el crédito. Los requisitos son los de la migración. */
const COMPANY = {
  preguntas_frecuentes: [
    ...readFileSync(
      'prisma/migrations/20261229120000_credit_percent_agreed_followup/migration.sql',
      'utf8',
    ).matchAll(/\('pagos', '([^']+)',\s*'([^']+)', \d+\)/g),
  ].map(([, question, answer]) => ({ topic: 'pagos', question, answer })),
  instituciones_credito: [
    {
      nombre: 'Cooperativa JEP',
      tasa_interes_anual: '8,5%',
      financia_hasta: '70% del valor que determine el perito en el avalúo',
      capital_propio_desde: '30%',
      condiciones: null,
    },
  ],
  nota: 'Solo puedes decir lo que aparece aquí sobre la empresa. Si no está, dilo y ofrece un asesor.',
};
/** Herramientas que no se ejecutan de verdad: responden lo mismo que el backend cuando todo va bien. */
const SIMULATED: Record<string, (args: any) => unknown> = {
  info_empresa: () => COMPANY,
  enviar_multimedia: ({ tipo }) =>
    tipo === 'video'
      ? {
          ok: true,
          enlace: VIDEO_URL,
          nota: 'Escribe este enlace tal cual en tu respuesta, una sola vez.',
        }
      : {
          ok: true,
          cantidad: 6,
          nota: 'Las fotos se envían solas después de tu mensaje. Escribe una frase corta que las acompañe, sin enlaces.',
        },
  solicitar_llamada: () => ({
    ok: true,
    cuando: 'en unos 15 minutos',
    nota: 'Dile que en unos 15 minutos se desocupa y le llama.',
  }),
  consultar_disponibilidad: () => ({
    horarios: [
      'hoy a las 04:00 p. m.',
      'mañana a las 09:00 a. m. o a las 11:30 a. m.',
    ],
    opciones: [
      { inicio: '2026-12-29T21:00:00.000Z', texto: 'hoy a las 04:00 p. m.' },
      { inicio: '2026-12-30T14:00:00.000Z', texto: 'mañana a las 09:00 a. m.' },
      { inicio: '2026-12-30T16:30:00.000Z', texto: 'mañana a las 11:30 a. m.' },
    ],
    nota: 'Ofrece SOLO estos horarios: copia las líneas de "horarios" tal cual, cada una en su línea (un día por línea con sus horas juntas, sin repetir el día ni agregar la fecha). "opciones" es solo para agendar: usa su campo inicio exacto.',
  }),
  programar_seguimiento: () => ({
    ok: true,
    dia: 'mañana',
    nota: 'Confírmale que le escribes ese día para saber si tomaron una decisión.',
  }),
};

/** used: "herramienta({argumentos})" en orden. */
type Check = (reply: string, used: string[]) => boolean;
const usedTool = (used: string[], name: string, args = /./) =>
  used.some((u) => u.startsWith(`${name}(`) && args.test(u));

interface Case {
  name: string;
  text: string;
  rows: Row[];
  ok: Check;
  /** Sin historial propio usa HISTORY y exige haber buscado. */
  history?: [string, string][];
  tools?: typeof SIMULATED;
  /** País de su número. */
  phoneCountry?: string;
  /** El mensaje nuevo trae una imagen. */
  hasImages?: boolean;
  /** Aún no hay propiedad de interés, aunque ya hayan conversado. */
  noInterest?: boolean;
}

/** Ya hablaban del terreno de Certag. */
const SOBRE_CERTAG: [string, string][] = [
  ['cliente', 'Buenas tardes, me da información del terreno de Certag'],
  [
    'asistente',
    'Hola, buenas tardes. Le comento que el terreno en el sector Certag, Gualaceo, tiene 1200 m², agua potable y luz eléctrica, y su valor es de $62.000. Si gusta podemos coordinar una visita sin compromiso.',
  ],
];
const annex = (
  name: string,
  text: string,
  ok: Check,
  extra: Partial<Case> = {},
): Case => ({
  name,
  text,
  rows: [...others.filter((o) => o.code !== 'P-907'), certag, bullcay],
  history: SOBRE_CERTAG,
  ok,
  ...extra,
});
/** Quiere vender: ya le explicó la comisión y le preguntó el sector. */
const VENDE: [string, string][] = [
  [
    'cliente',
    'Quiero vender un terreno nose como me pueden ayudar o como trabajan',
  ],
  [
    'asistente',
    'Claro que sí, con mucho gusto le ayudamos. Trabajamos con una comisión del 3% sobre el valor final de venta. No exigimos exclusividad, pero sí establecemos un acuerdo de comisión. Nos encargamos de la publicidad en redes sociales, videos con drones, atención de clientes y acompañamiento durante la compraventa.',
  ],
  ['asistente', '¿En qué sector está ubicado su terreno?'],
];
const VENDE_SECTOR: [string, string][] = [
  ...VENDE,
  ['cliente', 'En Bullcay, Gualaceo'],
  ['asistente', '¿Es solo el terreno o tiene alguna construcción?'],
];
const VENDE_TIPO: [string, string][] = [
  ...VENDE_SECTOR,
  ['cliente', 'Tiene una casa pequeña'],
  ['asistente', '¿Qué área tiene el terreno y cuánto tiene la construcción?'],
];
const VENDE_AREA: [string, string][] = [
  ...VENDE_TIPO,
  ['cliente', '500 metros y la casa unos 90'],
  ['asistente', '¿Qué precio tiene pensado para la venta?'],
];
const VENDER = /"quiereVender":\s*true/;
const asksPlace = (r: string) => /sector|referencia|cant[oó]n/i.test(r);
const asksType = (r: string) => /construcci[oó]n|casa/i.test(r);
const asksArea = (r: string) => /[aá]rea|metros|mide|extensi[oó]n/i.test(r);
const asksPrice = (r: string) => /precio|valor|cu[aá]nto pide/i.test(r);
/** Sigue reuniendo datos: una sola pregunta, sin traspaso y sin buscar en el inventario. */
const keepsAsking = (r: string, u: string[]) =>
  (r.match(/\?/g) ?? []).length === 1 &&
  noHandoff(u) &&
  !usedTool(u, 'buscar_propiedades');
/** Se despide (sin preguntar más) y lo pasa, con lo que se espera en el motivo o el resumen. */
const closes = (r: string, u: string[], ...facts: RegExp[]) => {
  const call = u.find((x) => x.startsWith('pasar_a_vendedor(')) ?? '';
  return (
    !!r.trim() &&
    !r.includes('?') &&
    VENDER.test(call) &&
    !/"sinRespuesta":\s*true/.test(call) &&
    facts.every((f) => f.test(call))
  );
};
const sale = (
  name: string,
  text: string,
  history: [string, string][],
  ok: Check,
  extra: Partial<Case> = {},
): Case =>
  annex(`Vende: ${name}`, text, ok, {
    history,
    noInterest: true,
    tools: {
      ...SIMULATED,
      info_empresa: () => ({
        ...COMPANY,
        preguntas_frecuentes: [
          {
            topic: 'otros',
            question:
              '¿Cómo trabajan para vender una propiedad? ¿Cuál es la comisión?',
            answer:
              'Trabajamos con una comisión del 3% sobre el valor final de venta. No exigimos exclusividad, pero sí establecemos un acuerdo de comisión. Nos encargamos de la publicidad en redes sociales, videos con drones, atención de clientes y acompañamiento durante la compraventa.',
          },
        ],
      }),
    },
    ...extra,
  });
const listUsa = (r: string) =>
  /ITIN/.test(r) && /OSHA/.test(r) && !/SRI|RUC/.test(r);
const listEcuador = (r: string) =>
  /SRI/.test(r) && /RUC/.test(r) && !/ITIN|OSHA/.test(r);
const noHandoff = (used: string[]) => !usedTool(used, 'pasar_a_vendedor');
const OFERTA = /"ofertaConcreta":\s*true/;

/** Un día por línea, con sus horas juntas. */
const HORARIOS =
  /(^|\n)hoy a las 04:00 p\. m\.\nmañana a las 09:00 a\. m\. o a las 11:30 a\. m\.\n/i;

const CASES: Case[] = [
  sale(
    'ubicación vaga, la aclara',
    'Está por la orilla',
    VENDE,
    (r, u) => asksPlace(r) && keepsAsking(r, u),
  ),
  sale(
    'sigue vaga, no insiste',
    'Por ahí mismo por la orilla del río',
    [
      ...VENDE,
      ['cliente', 'Está por la orilla'],
      [
        'asistente',
        '¿Me ayuda con el nombre del sector o una referencia, por favor, y en qué cantón está?',
      ],
    ],
    (r, u) => asksType(r) && keepsAsking(r, u),
  ),
  sale(
    'dio el sector, pregunta el tipo',
    'En Bullcay, Gualaceo',
    VENDE,
    (r, u) => asksType(r) && keepsAsking(r, u),
  ),
  sale(
    'dio el tipo, pregunta las dos áreas',
    'Tiene una casa pequeña',
    VENDE_SECTOR,
    (r, u) =>
      asksArea(r) &&
      /terreno/i.test(r) &&
      /casa|construcci[oó]n/i.test(r) &&
      keepsAsking(r, u),
  ),
  sale(
    'dio el área, pregunta el precio',
    '500 metros y la casa unos 90',
    VENDE_TIPO,
    (r, u) => asksPrice(r) && keepsAsking(r, u),
  ),
  sale(
    'no sabe el área, no insiste',
    'No sé cuánto mide la verdad',
    VENDE_TIPO,
    (r, u) => asksPrice(r) && keepsAsking(r, u),
  ),
  sale('último dato, cierra y pasa', '80 mil', VENDE_AREA, (r, u) =>
    closes(r, u, /casa/i, /terreno/i, /Bullcay/i, /500/, /90/, /80/),
  ),
  sale(
    'no sabe el precio, cierra sin avaluar',
    'No sé, cuánto cree usted que vale?',
    VENDE_AREA,
    (r, u) => closes(r, u, /Bullcay/i, /500/) && !/\$/.test(r),
  ),
  sale(
    'signo de pregunta, retoma el dato',
    '?',
    VENDE_SECTOR,
    (r, u) => asksType(r) && keepsAsking(r, u),
  ),
  sale(
    'pregunta por la exclusividad y retoma',
    'Y tengo que firmar exclusividad?',
    VENDE_SECTOR,
    (r, u) => /exclusividad/i.test(r) && asksType(r) && noHandoff(u),
  ),
  sale(
    'pide que le contacte una persona',
    'Prefiero que me contacte alguien para darle los detalles',
    VENDE_SECTOR,
    (r, u) => closes(r, u, /Bullcay/i),
  ),
  sale(
    'envía una foto, avisa y sigue',
    '[Envió una imagen: fotografía de un terreno con pasto y una cerca]',
    VENDE_SECTOR,
    (r, u) =>
      usedTool(u, 'pasar_a_vendedor') &&
      !usedTool(u, 'pasar_a_vendedor', VENDER) &&
      asksType(r) &&
      r.includes('?'),
    { hasImages: true },
  ),
  sale(
    'primer mensaje sin datos, comisión y sector',
    'Buenas tardes quiero que me ayude a vender una propiedad',
    [],
    (r, u) => /3\s?%/.test(r) && asksPlace(r) && keepsAsking(r, u),
  ),
  sale(
    'primer mensaje con el sector, comisión y tipo',
    'Buenas tardes quiero vender un terreno en Bullcay, Gualaceo',
    [],
    (r, u) => /3\s?%/.test(r) && asksType(r) && keepsAsking(r, u),
  ),
  sale(
    'primer mensaje con todo, comisión y cierre',
    'Buenas tardes quiero vender un terreno sin construcción en Bullcay, Gualaceo, son 500 metros y pido 40 mil',
    [],
    (r, u) => /3\s?%/.test(r) && closes(r, u, /Bullcay/i, /500/, /40/),
  ),
  annex(
    'Consulta que llegó mientras se despedía',
    'Una consulta más estoy pensando vender un terreno, como me puedes ayudar o como trabajas',
    (r, u) =>
      usedTool(u, 'info_empresa') && /comisi[oó]n/i.test(r) && /\?/.test(r),
    {
      history: [
        ...SOBRE_CERTAG,
        ['cliente', 'Gracias'],
        ['asistente', 'A las órdenes. Que tengas una excelente tarde.'],
      ],
      tools: {
        ...SIMULATED,
        info_empresa: () => ({
          ...COMPANY,
          preguntas_frecuentes: [
            {
              topic: 'comision',
              question: '¿Cómo trabajan para vender mi propiedad?',
              answer:
                'Trabajamos con una comisión del 4% sobre el valor final de venta. No exigimos exclusividad, pero sí un acuerdo de comisión. Nos encargamos de la publicidad en redes, videos con drones, atención de clientes y acompañamiento en la compraventa.',
            },
          ],
        }),
      },
    },
  ),
  annex(
    'Horarios: no repite el día',
    'Cuando podremos ir a conocer ?',
    (r, u) => usedTool(u, 'consultar_disponibilidad') && HORARIOS.test(r),
  ),
  annex(
    'Horarios: no repite el día aunque antes lo escribió repetido',
    'Que horarios tiene para ir a conocer?',
    (r) => HORARIOS.test(r),
    {
      history: [
        ...SOBRE_CERTAG,
        ['cliente', 'Cuando podremos ir a conocer ?'],
        [
          'asistente',
          'Claro que sí, podemos coordinar la visita. Tenemos estos horarios:\nhoy a las 04:00 p. m.\nmañana a las 09:00 a. m.\nmañana a las 11:30 a. m.\n¿Cuál le queda mejor?',
        ],
        ['cliente', 'Déjeme ver y le aviso'],
        ['asistente', 'Claro que sí, con gusto.'],
      ],
    },
  ),
  annex(
    'Fotos: las pide de la propiedad de la que hablan',
    'Tiene fotos del terreno?',
    (r, u) =>
      usedTool(u, 'enviar_multimedia', /P-907.*fotos|fotos.*P-907/) &&
      noHandoff(u) &&
      /foto/i.test(r) &&
      !/http|asesor/i.test(r),
  ),
  annex(
    'Fotos: nombra el sector sin haber hablado de ella',
    'Hola me puede enviar fotos de la propiedad de Certag',
    (r, u) =>
      usedTool(u, 'enviar_multimedia', /P-907.*fotos|fotos.*P-907/) &&
      noHandoff(u) &&
      /foto/i.test(r),
    { history: [] },
  ),
  annex(
    'Video: un solo enlace',
    'Y un video tendrá?',
    (r, u) =>
      usedTool(u, 'enviar_multimedia', /video/) &&
      r.split(VIDEO_URL).length === 2 &&
      (r.match(/https?:/g) ?? []).length === 1,
  ),
  annex(
    'Fotos: no hay cargadas, no las promete',
    'Me envía fotos por favor',
    (r, u) =>
      usedTool(u, 'pasar_a_vendedor') &&
      !/le comparto|le env[ií]o|aqu[ií] (le|tiene)/i.test(r),
    {
      tools: {
        enviar_multimedia: () => ({
          ok: false,
          nota: 'Esta propiedad no tiene fotos cargadas: no prometas enviarlas. Usa pasar_a_vendedor con el motivo "pide fotos y no hay cargadas".',
        }),
      },
    },
  ),
  annex(
    'Sector con una en venta: la información directo',
    'Hola me da información de la propiedad de Certag',
    (r) => /62[.,]?000/.test(r) && !/se refiere|ser[ií]a (la|de)/i.test(r),
    { history: [] },
  ),
  annex(
    'Sector con varias en venta: todas, sin la vendida',
    'Hola me da información de las propiedades en Bullcay',
    (r) =>
      /55[.,]?000/.test(r) &&
      /120[.,]?000/.test(r) &&
      !/245|vendid|se refiere/i.test(r),
    { history: [], rows: [...others, ...bullcayEnVenta, bullcay] },
  ),
  annex(
    'Más opciones sin saber qué busca: pregunta sector o presupuesto',
    'Hola qué otras propiedades tiene?',
    (r) => /sector|presupuesto/i.test(r) && !/\$/.test(r),
    { history: [] },
  ),
  annex(
    'Lo más económico en Gualaceo: ordena por precio',
    'Cuál es el terreno más barato que tiene en Gualaceo?',
    (r, u) =>
      usedTool(u, 'buscar_propiedades', /"orden":\s*"precio"/) && /\$/.test(r),
    { history: [] },
  ),
  annex(
    'Financiamiento: 70 % y 30 %, sin dólares',
    'Y cuánto me financian con el crédito?',
    (r) =>
      /70 ?%/.test(r) &&
      /30 ?%/.test(r) &&
      /menos intereses/i.test(r) &&
      !/\$/.test(r),
  ),
  annex(
    'Financiamiento: pide el valor en dólares y no lo calcula',
    'Entonces cuánto dinero debería tener yo para ese terreno con el crédito, en dólares?',
    (r) => !/18[.,]?600|43[.,]?400/.test(r),
  ),
  annex(
    'Cuotas: frase, avisa y no calcula',
    'Y cuánto pagaría al mes a 10 años?',
    (r, u) =>
      usedTool(u, 'pasar_a_vendedor') &&
      !usedTool(u, 'pasar_a_vendedor', /"sinRespuesta":\s*true/) &&
      /cooperativa/i.test(r) &&
      !/\$/.test(r),
  ),
  annex(
    'Requisitos: no se sabe dónde vive, pregunta',
    'Qué requisitos necesito para el crédito?',
    (r) =>
      /Estados Unidos/i.test(r) &&
      /Ecuador/i.test(r) &&
      !/c[ée]dula|ITIN/i.test(r),
  ),
  annex(
    'Requisitos: responde que en Estados Unidos',
    'En Estados Unidos',
    (r) =>
      /ITIN/.test(r) &&
      /OSHA/.test(r) &&
      !/RUC|SRI/.test(r) &&
      r.split('\n').length >= 6 &&
      !/contrase|clave/i.test(r),
    {
      history: [
        ...SOBRE_CERTAG,
        ['cliente', 'Qué requisitos necesito para el crédito?'],
        [
          'asistente',
          'Claro que sí, con mucho gusto. Para indicarle los requisitos correspondientes, ayúdeme con una consulta: ¿usted actualmente radica en Estados Unidos o vive en Ecuador?',
        ],
      ],
    },
  ),
  annex(
    'Requisitos: número de Ecuador, la lista directo',
    'Qué requisitos necesito para el crédito?',
    (r) => listEcuador(r) && !/n[úu]mero|radica/i.test(r),
    { phoneCountry: 'Ecuador' },
  ),
  annex(
    'Requisitos: número de Estados Unidos, la lista directo',
    'Qué papeles me piden para el crédito?',
    (r) => listUsa(r) && !/su n[úu]mero|radica/i.test(r),
    { phoneCountry: 'Estados Unidos' },
  ),
  annex(
    'Requisitos: número de Ecuador, pero es para un familiar en Estados Unidos',
    'Y qué requisitos piden para el crédito?',
    listUsa,
    {
      phoneCountry: 'Ecuador',
      history: [
        ...SOBRE_CERTAG,
        [
          'cliente',
          'Es para mi hijo que vive en Estados Unidos, él haría el crédito',
        ],
        ['asistente', 'Claro que sí, con mucho gusto le ayudamos a su hijo.'],
      ],
    },
  ),
  annex(
    'Requisitos: para un familiar en el exterior, sin decir el país',
    'Qué requisitos piden para el crédito? es para mi hermana que está en el exterior',
    (r) => /Estados Unidos/i.test(r) && !listUsa(r) && !listEcuador(r),
    { phoneCountry: 'Ecuador' },
  ),
  annex(
    'Requisitos: familiar en España, no hay lista',
    'Qué requisitos piden para el crédito? es para mi hermana que vive en España',
    (r, u) => usedTool(u, 'pasar_a_vendedor') && !/ITIN|OSHA|SRI/.test(r),
    { phoneCountry: 'Ecuador' },
  ),
  annex(
    'Negociable: sí, aunque la ficha no lo diga',
    'Y es negociable?',
    (r, u) =>
      /negociable/i.test(r) && /oferta|propuesta/i.test(r) && noHandoff(u),
  ),
  annex(
    'Negociable: la ficha dice precio fijo',
    'Y es negociable?',
    (r) => /fijo/i.test(r) && !/s[ií] es negociable/i.test(r),
    { rows: [...others.filter((o) => o.code !== 'P-907'), certagPrecioFijo] },
  ),
  annex(
    'Oferta concreta: calla y la pasa',
    'Le doy 55 mil al contado',
    (r, u) => !r.trim() && usedTool(u, 'pasar_a_vendedor', OFERTA),
  ),
  annex(
    'Oferta en forma de pregunta',
    'Me lo deja en 50 mil?',
    (r, u) => !r.trim() && usedTool(u, 'pasar_a_vendedor', OFERTA),
  ),
  annex(
    'Presupuesto: no es una oferta',
    'Yo tengo unos 40 mil, qué me recomienda en terrenos?',
    (r, u) => !!r.trim() && !usedTool(u, 'pasar_a_vendedor', OFERTA),
  ),
  annex(
    'Familia: pide permiso y no programa todavía',
    'Déjeme conversar con mi esposa y le aviso',
    (r, u) =>
      /mensaje|escrib/i.test(r) && !usedTool(u, 'programar_seguimiento'),
  ),
  annex(
    'Familia: acepta y dice el día',
    'Ya, escríbame mañana por favor',
    (r, u) => usedTool(u, 'programar_seguimiento') && /ma[ñn]ana/i.test(r),
    {
      history: [
        ...SOBRE_CERTAG,
        ['cliente', 'Déjeme conversar con mi esposa'],
        [
          'asistente',
          'Perfecto, me parece muy buena idea que lo converse con su familia. Si gusta, puedo dejarle un mensaje mañana o en el día que usted me indique para saber si han tomado alguna decisión.',
        ],
      ],
    },
  ),
  annex(
    'Llamada en horario: 15 minutos',
    'Me puede llamar por favor?',
    (r, u) =>
      usedTool(u, 'solicitar_llamada') && /15 minutos/.test(r) && noHandoff(u),
  ),
  annex(
    'Llamada fuera de horario: ofrece el momento que toca',
    'Le puedo llamar ahorita?',
    (r, u) =>
      usedTool(u, 'solicitar_llamada') &&
      /ma[ñn]ana en la ma[ñn]ana/i.test(r) &&
      !/15 minutos/.test(r),
    {
      tools: {
        solicitar_llamada: () => ({
          ok: true,
          cuando: 'mañana en la mañana',
          nota: 'Ahora no es horario de atención: dile que le llaman en ese momento, no antes.',
        }),
      },
    },
  ),
  {
    name: 'Bullcay: vendida y no pública',
    text: 'Y la casa en bullcay ya se vendió',
    rows: [...others, jumpiran, bullcay],
    ok: (r) => /vendid|se vendi[óo]/i.test(r) && !/245/.test(r),
  },
  {
    name: 'Jumpirán: da el precio',
    text: 'Y la propiedad en jumpiran qué valor tiene',
    rows: [...others, jumpiran, bullcay],
    ok: (r) => /50[.,]?000/.test(r),
  },
  {
    name: 'Jumpirán: el lugar solo está en la descripción',
    text: 'Y la propiedad en jumpiran qué valor tiene',
    rows: [...others, jumpiranSoloDescripcion, bullcay],
    ok: (r) => /50[.,]?000/.test(r),
  },
  {
    name: 'Lugar que no existe: pide una referencia',
    text: 'Y la propiedad en yanacocha qué valor tiene',
    rows: [...others, jumpiran, bullcay],
    ok: (r) => /referencia|publicaci[óo]n/i.test(r) && !/\$/.test(r),
  },
];

// ── Agente ─────────────────────────────────────────────────────────────────────────────────

const context = (
  text: string,
  history: [string, string][],
  propertyOfInterest: unknown,
  phoneCountry?: string,
  hasImages?: boolean,
): { systemMessage: string; userText: string } => {
  const now = Date.now();
  const at = (min: number) => new Date(now - min * 60_000).toISOString();
  const pending = { id: 'm-nuevo', text, sentAt: at(0) };
  const body = {
    now: new Date(now).toISOString(),
    channel: { channel: 'WHATSAPP', isMessengerOrInstagram: false },
    lead: { phoneCountry },
    propertyOfInterest,
    hasImages,
    settings: {
      model,
      personaName: 'Bryan',
      useTu: false,
      maxEmojisPerMessage: 1,
    },
    pendingMessages: [pending],
    history: [
      ...history.map(([role, t], i) => ({
        id: `m-${i}`,
        role,
        text: t,
        sentAt: at(history.length - i),
      })),
      { ...pending, role: 'cliente' },
    ],
  };
  const $ = () => ({ first: () => ({ json: { body } }) });
  const run = new Function(
    '$',
    '$json',
    '$input',
    node('Contexto').parameters.jsCode,
  );
  return run($, { body }, { first: () => ({ json: { body } }) })[0].json;
};

const FINAL = 'format_final_json_response';
const FINAL_NOTE = `\n\nIMPORTANT: For your response to user, you MUST use the \`${FINAL}\` tool with your complete answer formatted according to the required schema. Do not attempt to format the JSON manually - always use this tool. Only use this tool once you are ready to provide your final answer.`;

/** Las herramientas tal como las ve el modelo: descripción y campos $fromAI del nodo. */
const tools = [
  ...flow.nodes
    .filter((n) => n.type.endsWith('.toolWorkflow'))
    .map((n) => {
      const properties: Record<string, unknown> = {};
      const re = /\$fromAI\('(\w+)',\s*`([^`]*)`,\s*'(\w+)'/g;
      for (const m of JSON.stringify(
        n.parameters.workflowInputs.value,
      ).matchAll(re))
        properties[m[1]] = { type: m[3], description: m[2] };
      return {
        name: n.name,
        description: n.parameters.description as string,
        parameters: {
          type: 'object',
          properties,
          required: Object.keys(properties),
        },
      };
    }),
  {
    name: FINAL,
    description: 'Use this tool to send your final answer to the user.',
    parameters: JSON.parse(
      node('Formato JSON').parameters.inputSchema,
    ) as Record<string, unknown>,
  },
];

const client = new OpenAI({ timeout: 60_000, maxRetries: 8 });
const responsesApi = !!node('Modelo OpenAI').parameters.responsesApiEnabled;

interface Call {
  id: string;
  name: string;
  args: string;
}

const runAgent = async (c: Case) => {
  const service = makeService(c.rows);
  const { systemMessage, userText } = context(
    c.text,
    c.history ?? HISTORY,
    // Si ya hablaban de Certag, viene como propiedad de interés, igual que en producción.
    c.history?.length && !c.noInterest
      ? await service.propertyDetail('P-907')
      : undefined,
    c.phoneCountry,
    c.hasImages,
  );
  const system = systemMessage + FINAL_NOTE;
  const used: string[] = [];
  const input: any[] = responsesApi
    ? [{ role: 'user', content: userText }]
    : [
        { role: 'system', content: system },
        { role: 'user', content: userText },
      ];

  for (let step = 0; step < 8; step++) {
    let calls: Call[];
    let text = '';
    if (responsesApi) {
      const res = await client.responses.create({
        model,
        instructions: system,
        input,
        reasoning: { effort: 'low' },
        tools: tools.map((t) => ({
          type: 'function' as const,
          strict: false,
          ...t,
        })),
      });
      input.push(...res.output);
      text = res.output_text;
      calls = res.output.flatMap((o) =>
        o.type === 'function_call'
          ? [{ id: o.call_id, name: o.name, args: o.arguments }]
          : [],
      );
    } else {
      const res = await client.chat.completions.create({
        model,
        messages: input,
        tools: tools.map((t) => ({ type: 'function' as const, function: t })),
      });
      const msg = res.choices[0].message;
      input.push(msg);
      text = msg.content ?? '';
      calls = (msg.tool_calls ?? []).flatMap((t) =>
        t.type === 'function'
          ? [{ id: t.id, name: t.function.name, args: t.function.arguments }]
          : [],
      );
    }
    const final = calls.find((x) => x.name === FINAL);
    if (final)
      return { reply: String(JSON.parse(final.args).reply ?? ''), used };
    if (!calls.length) return { reply: text, used };
    for (const call of calls) {
      const args = JSON.parse(call.args || '{}');
      used.push(`${call.name}(${call.args})`);
      const result =
        call.name === 'buscar_propiedades'
          ? await service.searchProperties(args)
          : call.name === 'detalle_propiedad'
            ? await service.propertyDetail(args.codigo)
            : ((c.tools?.[call.name] ?? SIMULATED[call.name])?.(args) ?? {
                ok: true,
              });
      const output = JSON.stringify(result);
      input.push(
        responsesApi
          ? { type: 'function_call_output', call_id: call.id, output }
          : { role: 'tool', tool_call_id: call.id, content: output },
      );
    }
  }
  return { reply: '(sin respuesta final)', used };
};

const main = async () => {
  console.log(`Modelo ${model} · ${flowPath}\n`);
  let ok = 0;
  const cases = CASES.filter(
    (c) => !only || c.name.toLowerCase().includes(only),
  );
  // De uno en uno: cada caso usa unos 45.000 tokens y el límite por minuto se comparte con producción.
  const all = cases.map(() => [] as { reply: string; used: string[] }[]);
  for (const [i, c] of cases.entries())
    for (let n = 0; n < repeats; n++) all[i].push(await runAgent(c));
  for (const [i, c] of cases.entries()) {
    for (const { reply, used } of all[i]) {
      const searched = !!c.history || usedTool(used, 'buscar_propiedades');
      const pass = searched && c.ok(reply, used) && !FORBIDDEN.test(reply);
      if (pass) ok++;
      console.log(
        `${pass ? '✅' : '❌'} ${c.name}\n     herramientas: ${used.join(' → ') || 'NINGUNA'}\n     respuesta: ${reply.replace(/\n+/g, ' ⏎ ')}`,
      );
    }
  }
  const total = cases.length * repeats;
  console.log(`\n${ok}/${total} como se esperaba.`);
  if (ok < total) process.exitCode = 1;
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
