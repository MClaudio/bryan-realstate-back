import { placeTokens, searchByPlace } from './place-search';

const CITIES = ['Gualaceo', 'Cuenca', 'Chordeleg', 'Paute'];

interface Row {
  id: string;
  sector: string | null;
  texts?: string[];
}
const rows: Row[] = [
  {
    id: 'bullcay',
    sector: 'Sector Bullcay el Carmen',
    texts: [
      'Casa frente a la casa comunal de Bullcay el Carmen, terreno plano.',
    ],
  },
  {
    id: 'capilla',
    sector: 'Cerca de la capilla de la comunidad',
    texts: ['Casa en venta en el sector Cruz Tocteloma, Gualaceo.'],
  },
  { id: 'sanjuan', sector: 'Sector San juanpamba, parroquia Jadán' },
  {
    id: 'gerardo',
    sector: 'Comunidad de San Gerardo, Parroquia Mariano Moreno',
  },
  {
    id: 'plano',
    sector: 'Sector Ayaloma',
    texts: ['Terreno plano en medio de áreas verdes, a 6 minutos del centro.'],
  },
  { id: 'nulo', sector: null },
];
const find = (query: string) =>
  searchByPlace(placeTokens(query, CITIES), rows, (r) => ({
    sector: r.sector,
    texts: r.texts ?? [],
  })).map((h) => [h.row.id, h.match]);

describe('placeTokens', () => {
  it('quita palabras genéricas, tipos y el cantón', () => {
    expect(
      placeTokens('la casa del sector Bullcay, en Gualaceo', CITIES),
    ).toEqual(['bullcay']);
  });
  it('sin un lugar propio queda vacío', () => {
    expect(placeTokens('Gualaceo', CITIES)).toEqual([]);
    expect(placeTokens('cerca del centro', CITIES)).toEqual([]);
    expect(placeTokens('', CITIES)).toEqual([]);
  });
});

describe('searchByPlace', () => {
  it.each([
    'bullcay',
    'BULLCAY',
    'Bulcay',
    'Bullcay el Carmen',
    'comunidad de Bullcay',
  ])('encuentra "%s"', (q) => expect(find(q)).toEqual([['bullcay', 'sector']]));

  it('encuentra el lugar que solo está en la descripción', () => {
    expect(find('Cruz Tocteloma')).toEqual([['capilla', 'descripcion']]);
  });

  it('tolera espacios distintos y tildes', () => {
    expect(find('San Juan Pamba')).toEqual([['sanjuan', 'sector']]);
    expect(find('jadan')).toEqual([['sanjuan', 'sector']]);
  });

  it('coincidencia parcial: solo en el sector y marcada', () => {
    expect(find('Bullcay San Pedro')).toEqual([['bullcay', 'parcial']]);
  });

  it('"San" no basta para una coincidencia parcial', () => {
    expect(find('San Vicente')).toEqual([]);
  });

  it('no confunde "Llano Medio" con un terreno "plano en medio"', () => {
    expect(find('Llano Medio')).toEqual([]);
  });

  it('un lugar desconocido no devuelve nada', () => {
    expect(find('Pucaloma')).toEqual([]);
    expect(
      searchByPlace([], rows, (r) => ({ sector: r.sector, texts: [] })),
    ).toEqual([]);
  });
});
