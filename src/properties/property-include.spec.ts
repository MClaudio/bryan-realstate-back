import { publicPropertySelect } from './property-include';

describe('publicPropertySelect (rutas sin sesión)', () => {
  it.each(['owner', 'minPrice', 'maxPrice', 'commission', 'salePrice', 'observations', 'negotiationClient', 'negotiationClientId', 'advisorId'])(
    'no publica %s',
    (field) => {
      expect(publicPropertySelect).not.toHaveProperty(field);
    },
  );

  it('solo publica imágenes, nunca documentos', () => {
    expect(publicPropertySelect.files.where).toEqual({ fileType: 'image' });
  });

  it('del asesor solo sale el nombre', () => {
    expect(Object.keys(publicPropertySelect.advisor.select).sort()).toEqual(['firstName', 'id', 'lastName']);
  });
});
