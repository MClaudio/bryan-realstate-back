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
    expect(decodeURIComponent(dm)).toContain('Hola, me interesa la propiedad de su publicación (ref FB-AB12C)');
    expect(decodeURIComponent(dm)).not.toContain('P-001'); // el código es interno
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
    expect(validateDmTemplate('Te cuento de {codigo}')).toMatch(/\{codigo\}/); // código interno: ya no se permite
    expect(validateDmTemplate('{tipo} en {sector}, {canton}')).toBeNull();
  });

  it('con varias propiedades pregunta cuál, sin adivinar', () => {
    const dm = renderAmbiguousDm(
      'Ana',
      [prop, { ...prop, code: 'P-002', propertyType: PropertyType.Casa, referenceSector: 'El Centro' }],
      null,
    );
    expect(dm).toContain('terreno en Gualaceo y casa en El Centro, Gualaceo');
    expect(dm).not.toMatch(/P-00\d/); // el código es interno
    expect(dm).toContain('¿Cuál te interesa?');
  });
});

import { renderTiktokReply, validateTiktokReply } from './comment-dm';

describe('Respuestas de TikTok (solo públicas)', () => {
  it('exigen {ref_code} y no admiten enlaces', () => {
    expect(validateTiktokReply('Escríbenos al WhatsApp del perfil con el código {ref_code}')).toBeNull();
    expect(validateTiktokReply('Escríbenos al WhatsApp del perfil')).toMatch(/\{ref_code\}/);
    expect(validateTiktokReply('Escríbenos a wa.me/593999 con {ref_code}')).toMatch(/no pueden tener enlaces/);
    expect(validateTiktokReply('Mira https://x.com {ref_code}')).toMatch(/no pueden tener enlaces/);
    expect(validateTiktokReply('Hola {nombre} {ref_code}')).toMatch(/\{nombre\}/);
    expect(validateTiktokReply('x'.repeat(150) + ' {ref_code}')).toMatch(/muy larga/);
    expect(validateTiktokReply('¡Hola, {usuario}! ' + 'x'.repeat(120) + ' {ref_code}')).toMatch(/muy larga/);
  });

  it('arma la respuesta con @usuario y el código, dentro de 150 caracteres', () => {
    const r = renderTiktokReply('¡Hola, {usuario}! Escríbenos al WhatsApp del perfil con el código {ref_code}', { username: 'ana.re', refCode: 'TK-AB12C' });
    expect(r).toBe('¡Hola, @ana.re! Escríbenos al WhatsApp del perfil con el código TK-AB12C');
    expect(renderTiktokReply('¡Hola, {usuario}! Código {ref_code}', { username: null, refCode: 'TK-X' })).toBe('¡Hola! Código TK-X');
    expect(renderTiktokReply('x'.repeat(300) + ' {ref_code}', { username: null, refCode: 'TK-X' }).length).toBeLessThanOrEqual(150);
  });
});
