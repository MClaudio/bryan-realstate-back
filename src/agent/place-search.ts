import { normalizeForKeyword } from '../lead-capture/keyword-matcher.service';
import { levenshtein } from '../recommendations/text-utils';

/**
 * Busca propiedades por el lugar que nombró el cliente ("la casa de Bullcay"). El sector de la ficha es texto
 * libre y a veces es solo una referencia ("Cerca de la capilla"), con el nombre real del lugar en la descripción.
 */

/** Dónde coincidió. "parcial": solo una parte del nombre; hay que confirmarlo con el cliente. */
export type PlaceMatch = 'sector' | 'descripcion' | 'parcial';

export interface PlaceSource {
  sector: string | null;
  texts: (string | null)[];
}

/** Palabras que no distinguen un lugar de otro. */
const GENERIC = new Set(
  (
    'a al con de del el en es esta este esa ese la las lo los mi por que se su un una y o ya ' +
    'sector barrio comunidad parroquia ciudadela canton ciudad provincia zona lugar calle avenida av via ' +
    'cerca junto frente lado atras entrada principal centro cantonal azuay ecuador ' +
    'casa casas terreno terrenos lote lotes finca quinta departamento departamentos propiedad propiedades venta'
  ).split(' '),
);
/** Nombres muy repetidos: no bastan para una coincidencia parcial. */
const WEAK = new Set(['san', 'santa', 'santo']);

const MIN_FUZZY = 5;
/** En las descripciones hay muchas palabras comunes ("plano" se parece a "llano"): se exige una más larga. */
const MIN_FUZZY_TEXT = 6;
const MIN_COMPACT = 8;

const words = (value: string | null): string[] =>
  normalizeForKeyword(value)
    .split(/[\s-]+/)
    .filter((w) => w && !GENERIC.has(w));

/** Palabras que identifican el lugar. Vacío si solo dijo algo genérico o el cantón. */
export const placeTokens = (query: string, cities: string[]): string[] => {
  const cityWords = new Set(cities.flatMap(words));
  return words(query).filter((w) => !cityWords.has(w));
};

const similar = (a: string, b: string, minLength: number): boolean =>
  a === b ||
  (minLength > 0 &&
    a.length >= minLength &&
    b.length >= minLength &&
    Math.abs(a.length - b.length) <= 1 &&
    levenshtein(a, b) <= 1);

/** El nombre completo, en cualquier orden, dentro del sector. */
const inSector = (tokens: string[], sector: string[], fuzzy: number) =>
  tokens.every((t) => sector.some((w) => similar(t, w, fuzzy)));

/** El nombre completo y seguido dentro de un texto largo. */
const inText = (tokens: string[], text: string[], fuzzy: number) =>
  text.some((_, i) =>
    tokens.every(
      (t, j) => i + j < text.length && similar(t, text[i + j], fuzzy),
    ),
  );

/** Mismo nombre con otros espacios: "San Juan Pamba" / "San Juanpamba". */
const sameCompact = (tokens: string[], text: string[]) => {
  const place = tokens.join('');
  return place.length >= MIN_COMPACT && text.join('').includes(place);
};

/**
 * Filas que coinciden con el lugar; primero las del sector. Los nombres mal escritos solo cuentan si ninguna
 * coincide tal cual, y las coincidencias parciales solo si tampoco hay ninguna completa.
 */
export const searchByPlace = <T>(
  tokens: string[],
  rows: T[],
  source: (row: T) => PlaceSource,
): { row: T; match: PlaceMatch }[] => {
  if (!tokens.length) return [];
  const items = rows.map((row) => {
    const s = source(row);
    return { row, sector: words(s.sector), texts: s.texts.map(words) };
  });

  const full = (fuzzy: boolean) => {
    const hits = (
      match: PlaceMatch,
      test: (i: (typeof items)[number]) => boolean,
    ) => items.filter(test).map(({ row }) => ({ row, match }));
    const bySector = hits(
      'sector',
      (i) =>
        inSector(tokens, i.sector, fuzzy ? MIN_FUZZY : 0) ||
        sameCompact(tokens, i.sector),
    );
    const found = new Set(bySector.map((h) => h.row));
    const byText = hits(
      'descripcion',
      (i) =>
        !found.has(i.row) &&
        i.texts.some(
          (t) =>
            inText(tokens, t, fuzzy ? MIN_FUZZY_TEXT : 0) ||
            sameCompact(tokens, t),
        ),
    );
    return [...bySector, ...byText];
  };

  const exact = full(false);
  if (exact.length) return exact;
  const misspelled = full(true);
  if (misspelled.length) return misspelled;

  const strong = tokens.filter((t) => t.length >= MIN_FUZZY && !WEAK.has(t));
  return items
    .filter((i) =>
      strong.some((t) => i.sector.some((w) => similar(t, w, MIN_FUZZY))),
    )
    .map(({ row }) => ({ row, match: 'parcial' as const }));
};
