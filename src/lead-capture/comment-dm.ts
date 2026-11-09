import { PropertyType } from '@prisma/client';

/**
 * Plantillas de respuesta a comentarios (FB/IG). El DM es SOLO TEXTO: sin fotos, sin ubicación
 * (ni Maps ni coordenadas) y sin enlaces, salvo el wa.me de la empresa ({link_whatsapp}).
 */
export const DM_VARIABLES = [
  'nombre',
  'codigo',
  'tipo',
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
  const text = code ? `Hola, me interesa ${code} (ref ${ref})` : `Hola, vi su publicación (ref ${ref})`;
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
    codigo: p.code,
    tipo: TYPE_LABEL[p.propertyType],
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
  const list = options
    .slice(0, 4)
    .map((p) => `${p.code} (${TYPE_LABEL[p.propertyType]}${p.cityName ? `, ${p.cityName}` : ''})`);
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
