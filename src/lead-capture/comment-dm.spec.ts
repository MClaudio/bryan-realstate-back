import { PropertyType } from '@prisma/client';
import { renderAmbiguousDm, renderDm, validateDmTemplate, whatsappLink } from './comment-dm';

const prop = {
  code: 'P-001',
  propertyType: PropertyType.Terreno,
  cityName: 'Gualaceo',
  referenceSector: null,
  landArea: 450,
  constructionArea: null,
  price: 28000,
  basicServices: ['agua', 'luz'],
};

describe('DM de comentarios (solo texto)', () => {
  it('arma el DM con los datos de la ficha y el wa.me con ref', () => {
    const link = whatsappLink('+593 99 999 9999', 'P-001', 'FB-AB12C');
    const dm = renderDm(null, { authorName: 'Juan Pérez', property: prop, link });
    expect(dm).toContain('¡Hola, Juan!');
    expect(dm).toContain('terreno en Gualaceo, 450 m², a USD 28.000');
    expect(dm).toContain('Cuenta con agua y luz.');
    expect(dm).toContain('https://wa.me/593999999999?text=');
    expect(decodeURIComponent(dm)).toContain('Hola, me interesa P-001 (ref FB-AB12C)');
    expect(dm).not.toMatch(/maps|goo\.gl|\.jpg|\.png/i);
  });

  it('limpia el texto cuando faltan datos', () => {
    const dm = renderDm(null, {
      authorName: null,
      property: { ...prop, cityName: null, landArea: null, basicServices: [] },
      link: null,
    });
    expect(dm.startsWith('¡Hola!')).toBe(true);
    expect(dm).not.toMatch(/,\s*,|\s{2,}|en\s*,/);
  });

  it('rechaza plantillas con enlaces o variables desconocidas', () => {
    expect(validateDmTemplate('Mira las fotos en https://x.com/p')).toMatch(/no puede tener enlaces/);
    expect(validateDmTemplate('Ubicación: maps.app.goo.gl/abc')).toMatch(/no puede tener enlaces/);
    expect(validateDmTemplate('Hola {nombre}, {foto}')).toMatch(/\{foto\}/);
    expect(validateDmTemplate('Hola {nombre}, escríbenos: {link_whatsapp}')).toBeNull();
  });

  it('con varias propiedades pregunta cuál, sin adivinar', () => {
    const dm = renderAmbiguousDm('Ana', [prop, { ...prop, code: 'P-002', propertyType: PropertyType.Casa }], null);
    expect(dm).toContain('P-001 (terreno, Gualaceo) y P-002 (casa, Gualaceo)');
    expect(dm).toContain('¿Cuál te interesa?');
  });
});
