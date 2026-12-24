/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await, @typescript-eslint/no-implied-eval */
/**
 * Prueba si el agente de clientes busca la propiedad cuando el cliente nombra un sector, con el modelo de verdad
 * (usa OPENAI_API_KEY). Ejecuta el prompt y las herramientas del JSON de BRE-31 con la búsqueda real del backend y
 * fichas de ejemplo: no usa la base de datos, no escribe a nadie. No corre en CI. Uso, desde backend/:
 *   npx tsx scripts/eval-agent-place.ts [modelo] [repeticiones] [ruta del JSON de BRE-31]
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

const row = (over: Record<string, unknown>) => ({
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
  ...over,
});
type Row = ReturnType<typeof row> & Record<string, any>;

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
  return new AgentToolsService(prisma as any, {} as any, {} as any, {} as any);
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

interface Case {
  name: string;
  text: string;
  rows: Row[];
  ok: (reply: string) => boolean;
}
const CASES: Case[] = [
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

const context = (text: string): { systemMessage: string; userText: string } => {
  const now = Date.now();
  const at = (min: number) => new Date(now - min * 60_000).toISOString();
  const pending = { id: 'm-nuevo', text, sentAt: at(0) };
  const body = {
    now: new Date(now).toISOString(),
    channel: { channel: 'WHATSAPP', isMessengerOrInstagram: false },
    lead: {},
    settings: {
      model,
      personaName: 'Bryan',
      useTu: false,
      maxEmojisPerMessage: 1,
    },
    pendingMessages: [pending],
    history: [
      ...HISTORY.map(([role, t], i) => ({
        id: `m-${i}`,
        role,
        text: t,
        sentAt: at(HISTORY.length - i),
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

const client = new OpenAI({ timeout: 60_000, maxRetries: 3 });
const responsesApi = !!node('Modelo OpenAI').parameters.responsesApiEnabled;

interface Call {
  id: string;
  name: string;
  args: string;
}

const runAgent = async (c: Case) => {
  const { systemMessage, userText } = context(c.text);
  const system = systemMessage + FINAL_NOTE;
  const service = makeService(c.rows);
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
            : { ok: true };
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
  // Todo a la vez; el resultado se imprime en orden.
  const all = await Promise.all(
    CASES.map((c) =>
      Promise.all(Array.from({ length: repeats }, () => runAgent(c))),
    ),
  );
  for (const [i, c] of CASES.entries()) {
    for (const { reply, used } of all[i]) {
      const searched = used.some((u) => u.startsWith('buscar_propiedades'));
      const pass = searched && c.ok(reply) && !FORBIDDEN.test(reply);
      if (pass) ok++;
      console.log(
        `${pass ? '✅' : '❌'} ${c.name}\n     herramientas: ${used.join(' → ') || 'NINGUNA'}\n     respuesta: ${reply.replace(/\n+/g, ' ⏎ ')}`,
      );
    }
  }
  const total = CASES.length * repeats;
  console.log(`\n${ok}/${total} como se esperaba.`);
  if (ok < total) process.exitCode = 1;
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
