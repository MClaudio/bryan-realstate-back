import { createHash } from 'crypto';
import { PropertyType } from '@prisma/client';
import { validateReply } from '../agent/reply-validator';

/**
 * Texto del aviso de nueva propiedad. Va como variable {{2}} de la plantilla de Meta
 * "nueva_propiedad_interes": "Hola {{1}} 👋 / {{2}} / Responde a este mensaje si quieres más información."
 * Reglas de Meta para variables: sin saltos de línea ni tabulaciones y sin más de 4 espacios seguidos.
 */
export const MAX_ALERT_CHARS = 450;

const TYPE: Record<PropertyType, string> = {
  Casa: 'Casa',
  Terreno: 'Terreno',
  Casa_y_terreno: 'Casa con terreno',
  Departamento: 'Departamento',
  Finca: 'Finca',
  Lote: 'Lote',
};

export interface AlertFacts {
  codigo: string;
  tipo: string;
  canton: string | null;
  sector: string | null;
  area_terreno_m2: number | null;
  area_construccion_m2: number | null;
  precio_usd: number | null;
  servicios: string[];
  descripcion: string | null;
}

export const buildAlertFacts = (p: {
  code: string;
  propertyType: PropertyType;
  city?: { name: string } | null;
  referenceSector?: string | null;
  landArea?: unknown;
  constructionArea?: unknown;
  price?: unknown;
  hasBasicServices?: boolean;
  basicServices?: unknown;
  publicShortDescription?: string | null;
}): AlertFacts => ({
  codigo: p.code,
  tipo: TYPE[p.propertyType],
  canton: p.city?.name ?? null,
  sector: p.referenceSector ?? null,
  area_terreno_m2: Number(p.landArea) || null,
  area_construccion_m2: Number(p.constructionArea) || null,
  precio_usd: Number(p.price) || null,
  servicios: p.hasBasicServices && Array.isArray(p.basicServices) ? (p.basicServices as unknown[]).map(String) : [],
  descripcion: p.publicShortDescription ?? null,
});

export const factsHash = (f: AlertFacts) => createHash('sha256').update(JSON.stringify(f)).digest('hex');

const usd = (n: number) => `USD ${Math.round(n).toLocaleString('es-EC')}`;
const m2 = (n: number) => `${Math.round(n).toLocaleString('es-EC')} m²`;

/** Texto armado sin IA (respaldo si la IA falla o está desactivada). */
export function fallbackAlertText(f: AlertFacts): string {
  const where = [f.sector, f.canton].filter(Boolean).join(', ');
  const area = f.area_terreno_m2 ? m2(f.area_terreno_m2) : f.area_construccion_m2 ? m2(f.area_construccion_m2) : null;
  const parts = [
    `Acaba de entrar una propiedad que encaja con lo que buscas: ${f.tipo.toLowerCase()}${where ? ` en ${where}` : ''}`,
    area,
    f.precio_usd ? `a ${usd(f.precio_usd)}` : null,
  ].filter(Boolean);
  const services = f.servicios.length ? ` Cuenta con ${f.servicios.join(', ')}.` : '';
  return `${parts.join(', ')}.${services} ¿Te gustaría conocerla?`;
}

/** Normaliza para la variable de la plantilla: una sola línea, sin espacios de más. */
export const toTemplateVariable = (text: string): string =>
  text.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, MAX_ALERT_CHARS);

/**
 * Valida el texto (generado o editado por el usuario) con las mismas reglas del agente:
 * toda cifra debe estar en la ficha, sin enlaces, máximo 1 emoji, sin frases de plantilla.
 */
export function validateAlertText(text: string, facts: AlertFacts): { ok: boolean; text: string; violations: string[] } {
  const single = toTemplateVariable(text);
  if (single.length < 20) return { ok: false, text: single, violations: ['muy_corto'] };
  const result = validateReply({ reply: single, facts: [facts], allowedHosts: [], maxEmojisPerMessage: 1 });
  if (result.status === 'BLOCKED') return { ok: false, text: single, violations: result.violations };
  return { ok: true, text: toTemplateVariable(result.messages.join(' ')), violations: result.violations };
}

/** Vista previa como la verá el cliente en WhatsApp. */
export const renderAlertPreview = (firstName: string | null, content: string) =>
  `Hola ${firstName?.trim() || ''} 👋\n\n${content}\n\nResponde a este mensaje si quieres más información.`.replace('Hola  👋', 'Hola 👋');

export const ALERT_BUTTONS = ['Quiero más info', 'No me interesa', 'No deseo recibir avisos'] as const;
