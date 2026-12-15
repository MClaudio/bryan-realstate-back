import { normalizeStyleExamples, STYLE_EXAMPLES_MAX, validateStyleExamples } from './style-examples';

describe('mensajes de ejemplo del agente', () => {
  it('limpia espacios, une líneas sueltas y quita vacíos y repetidos', () => {
    expect(
      normalizeStyleExamples(['  hola te saluda bryan  en que puedo ayudarte ', '', 'claro con gusto\nya le busco y le aviso', 'Esta bien', 'esta bien']),
    ).toEqual(['hola te saluda bryan en que puedo ayudarte', 'claro con gusto ya le busco y le aviso', 'Esta bien']);
  });

  it('acepta mensajes sin datos personales', () => {
    expect(validateStyleExamples(['hola te saluda bryan en que puedo ayudarte', 'el terreno tiene 450 m2 y esta en 28 mil'])).toBeNull();
  });

  it('rechaza teléfonos, correos, enlaces y códigos internos', () => {
    expect(validateStyleExamples(['escribeme al 0991234567'])).toMatch(/teléfono/);
    expect(validateStyleExamples(['mi correo es ventas@brian.ec'])).toMatch(/correo/);
    expect(validateStyleExamples(['mira aqui wa.me/593991234567'])).toMatch(/enlace/);
    expect(validateStyleExamples(['es el COD-123'])).toMatch(/código/);
    expect(validateStyleExamples(['tu codigo es TK-AB12C'])).toMatch(/código/);
  });

  it('limita la cantidad y el largo', () => {
    expect(validateStyleExamples(Array.from({ length: STYLE_EXAMPLES_MAX + 1 }, (_, i) => `mensaje ${i}`))).toMatch(/Máximo/);
    expect(validateStyleExamples(['a'.repeat(401)])).toMatch(/400/);
  });
});
