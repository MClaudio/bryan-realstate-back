import { PropertyType } from '@prisma/client';

/**
 * Plantillas de respuesta a comentarios (FB/IG). El DM es SOLO TEXTO: sin fotos, sin ubicación
 * (ni Maps ni coordenadas) y sin enlaces, salvo el wa.me de la empresa ({link_whatsapp}).
 */
// Sin {codigo}: el código de la propiedad es interno y nunca se le muestra al cliente. Una plantilla vieja que
// aún lo tenga lo deja vacío al armar el DM.
export const DM_VARIABLES = [
  'nombre',
  'tipo',
  'sector',
  'canton',
  'area',
  'precio',
  'servicios',
  'link_whatsapp',
] as const;

export const DEFAULT_DM_TEMPLATE =
  '¡Hola, {nombre}! Gracias por escribir en la publicación. Te cuento: {tipo} en {canton}, {area}, a {precio}. {servicios}' +
  'Si quieres más detalles o coordinar una visita, escríbeme por aquí o a nuestro WhatsApp: {link_whatsapp}';

export const DEFAULT_PUBLIC_REPLIES = [
  '¡Gracias por tu interés! Te escribimos por mensaje privado.',
  '¡Hola! Revisa tu bandeja, te enviamos la información.',
  'Te acabamos de enviar los detalles por interno.',
];

const TYPE_LABEL: Record<PropertyType, string> = {
  Casa: 'casa',
  Terreno: 'terreno',
  Casa_y_terreno: 'casa con terreno',
  Departamento: 'departamento',
  Finca: 'finca',
  Lote: 'lote',
};

const URL_LIKE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|ec|net|org|app|ly|gl|me)\b)/i;

/** Error de validación de la plantilla, o null si es válida. */
export function validateDmTemplate(template: string | null | undefined): string | null {
  if (!template) return null;
  const withoutVars = template.replace(/\{[a-z_]+\}/g, '');
  if (URL_LIKE.test(withoutVars)) {
    return 'La plantilla no puede tener enlaces, fotos ni ubicación. Para WhatsApp usa la variable {link_whatsapp}.';
  }
  const unknown = [...template.matchAll(/\{([a-z_]+)\}/g)]
    .map((m) => m[1])
    .filter((v) => !(DM_VARIABLES as readonly string[]).includes(v));
  if (unknown.length) return `Variables no permitidas: ${[...new Set(unknown)].map((v) => `{${v}}`).join(', ')}`;
  return null;
}

export interface DmProperty {
  code: string;
  propertyType: PropertyType;
  cityName: string | null;
  referenceSector: string | null;
  landArea: number | null;
  constructionArea: number | null;
  price: number;
  basicServices: string[];
}

const usd = (n: number) => `USD ${Math.round(n).toLocaleString('es-EC')}`;
const m2 = (n: number) => `${Math.round(n).toLocaleString('es-EC')} m²`;

export const whatsappLink = (companyNumber: string | null | undefined, code: string | null, ref: string): string | null => {
  const digits = String(companyNumber ?? '').replace(/\D/g, '');
  if (!digits) return null;
  // El ref (FB-/IG-) es lo que une el chat de WhatsApp con el comentario; el código de la propiedad no se
  // muestra (el lead ya tiene su propiedad por el ref).
  const text = code ? `Hola, me interesa la propiedad de su publicación (ref ${ref})` : `Hola, vi su publicación (ref ${ref})`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};

/**
 * Link para que quien escribe por Messenger, Instagram o la web continúe por el WhatsApp de la empresa.
 * El ref del lead va en el texto prellenado: al escribir, el chat de WhatsApp se une al mismo lead.
 */
export const continueOnWhatsappLink = (companyNumber: string | null | undefined, ref: string | null | undefined): string | null => {
  const digits = String(companyNumber ?? '').replace(/\D/g, '');
  if (!digits) return null;
  const text = ref ? `Hola, quiero continuar por WhatsApp (ref ${ref})` : 'Hola, quiero continuar por WhatsApp';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};

const firstName = (name: string | null | undefined) =>
  String(name ?? '').trim().split(/\s+/)[0]?.replace(/[^\p{L}'-]/gu, '') || '';

const joinList = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;

/** Arma el DM con los datos de la ficha. Todo dato sale de la propiedad (nunca inventado). */
export function renderDm(
  template: string | null | undefined,
  input: { authorName: string | null; property: DmProperty; link: string | null },
): string {
  const p = input.property;
  const area = p.landArea ? m2(p.landArea) : p.constructionArea ? m2(p.constructionArea) : '';
  const services = p.basicServices.filter(Boolean);
  const vars: Record<string, string> = {
    nombre: firstName(input.authorName),
    tipo: TYPE_LABEL[p.propertyType],
    sector: p.referenceSector ?? '',
    canton: p.cityName ?? p.referenceSector ?? '',
    area,
    precio: p.price ? usd(p.price) : '',
    servicios: services.length ? `Cuenta con ${joinList(services)}. ` : '',
    link_whatsapp: input.link ?? '',
  };
  let text = (template || DEFAULT_DM_TEMPLATE).replace(/\{([a-z_]+)\}/g, (_, k: string) => vars[k] ?? '');
  // Limpia restos cuando falta un dato ("¡Hola, !", ", ,", "en ,", espacios dobles…).
  text = text
    .replace(/¡Hola,\s*!/g, '¡Hola!')
    .replace(/\s+,/g, ',')
    .replace(/,\s*,/g, ',')
    .replace(/\ben\s*,/g, ',')
    .replace(/,\s*\./g, '.')
    .replace(/\ba\s*\./g, '.')
    .replace(/:\s*$/g, '.')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return text;
}

/** DM cuando la palabra corresponde a varias propiedades: no se adivina, se pregunta. */
export function renderAmbiguousDm(
  authorName: string | null,
  options: DmProperty[],
  link: string | null,
): string {
  const name = firstName(authorName);
  // Se describe cada opción por tipo y lugar: el código de la propiedad es interno y no se le muestra al cliente.
  const list = options.slice(0, 4).map((p) => {
    const place = [p.referenceSector, p.cityName].filter(Boolean).join(', ');
    return `${TYPE_LABEL[p.propertyType].toLowerCase()}${place ? ` en ${place}` : ''}`;
  });
  return [
    `¡Hola${name ? `, ${name}` : ''}! Gracias por tu interés. Tenemos estas opciones: ${joinList(list)}.`,
    `¿Cuál te interesa? Escríbenos por aquí${link ? ` o a nuestro WhatsApp: ${link}` : '.'}`,
  ].join(' ');
}

export const pickVariant = (variants: string[] | null | undefined, fallback: string[]): string => {
  const list = (variants ?? []).map((v) => v.trim()).filter(Boolean);
  const pool = list.length ? list : fallback;
  return pool[Math.floor(Math.random() * pool.length)];
};

// ── TikTok: solo respuesta PÚBLICA (TikTok no permite DM a quien comenta) ─────────────────────

export const TIKTOK_VARIABLES = ['usuario', 'ref_code'] as const;

export const DEFAULT_TIKTOK_REPLIES = [
  '¡Hola, {usuario}! Te pasamos toda la información por WhatsApp: escríbenos al link del perfil con el código {ref_code}',
  'Gracias por comentar. Escríbenos al WhatsApp del perfil con el código {ref_code} y te contamos todo.',
];

/**
 * Las respuestas de TikTok no pueden llevar enlaces (TikTok oculta esos comentarios) y deben
 * incluir {ref_code}: es lo que une al comentario con la conversación de WhatsApp.
 */
export function validateTiktokReply(template: string): string | null {
  const withoutVars = template.replace(/\{[a-z_]+\}/g, '');
  if (URL_LIKE.test(withoutVars) || /wa\.me/i.test(withoutVars)) {
    return 'Las respuestas de TikTok no pueden tener enlaces (TikTok oculta esos comentarios). Indica "el link del perfil".';
  }
  if (!template.includes('{ref_code}')) return 'Cada respuesta de TikTok debe incluir {ref_code}.';
  // TikTok limita el comentario a 150 caracteres: se mide con un @usuario largo (24) y el código (8),
  // para que el recorte nunca corte el código de referencia.
  const estimated = template
    .replace(/\{usuario\}/g, '@' + 'u'.repeat(23))
    .replace(/\{ref_code\}/g, 'TK-XXXXX').length;
  if (estimated > 150) return `La respuesta es muy larga para TikTok (máximo unos ${150 - (estimated - template.length)} caracteres).`;
  const unknown = [...template.matchAll(/\{([a-z_]+)\}/g)]
    .map((m) => m[1])
    .filter((v) => !(TIKTOK_VARIABLES as readonly string[]).includes(v));
  if (unknown.length) return `Variables no permitidas en TikTok: ${[...new Set(unknown)].map((v) => `{${v}}`).join(', ')}`;
  return null;
}

export function renderTiktokReply(template: string, input: { username: string | null; refCode: string }): string {
  const user = input.username ? `@${input.username.replace(/^@/, '')}` : '';
  return template
    .replace(/\{usuario\}/g, user)
    .replace(/\{ref_code\}/g, input.refCode)
    .replace(/¡Hola,\s*!/g, '¡Hola!')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .slice(0, 150); // límite de largo de comentario en TikTok
}
