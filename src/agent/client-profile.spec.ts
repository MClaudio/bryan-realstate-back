import {
  appendAssistantNote,
  BLOCK_END,
  BLOCK_START,
  mergeProfile,
  preferencesSummary,
  profileHash,
  sanitizePreferences,
  upsertAssistantBlock,
} from './client-profile';

const NOW = new Date('2026-11-08T15:00:00Z');

describe('perfil de intereses', () => {
  it('fusiona escalares (reemplaza) y listas (suma sin repetir)', () => {
    const a = mergeProfile({}, [
      { field: 'tipo', value: 'Terreno' },
      { field: 'zonas', value: ['Gualaceo'] },
      { field: 'presupuesto_max', value: 30000 },
    ]);
    const b = mergeProfile(a.profile, [
      { field: 'zonas', value: ['Paute', 'Gualaceo'] },
      { field: 'tipo', value: 'Casa' },
    ]);
    expect(b.profile).toMatchObject({ tipo: 'Casa', zonas: ['Gualaceo', 'Paute'], presupuesto_max: 30000 });
    expect(b.changed.sort()).toEqual(['tipo', 'zonas']);
  });

  it('el mismo dato repetido no cambia la huella (no recalcula recomendaciones)', () => {
    const a = mergeProfile({}, [{ field: 'zonas', value: 'Paute' }]);
    const b = mergeProfile(a.profile, [{ field: 'zonas', value: 'Paute' }]);
    expect(b.changed).toEqual([]);
    expect(profileHash(a.profile)).toBe(profileHash(b.profile));
  });

  it('escribe el bloque del asistente sin tocar el texto del asesor y lo reemplaza al actualizar', () => {
    const manual = 'Cliente referido por Pedro. Le interesa algo cerca de la familia.';
    const p1 = mergeProfile({}, [
      { field: 'tipo', value: 'Terreno' },
      { field: 'uso', value: 'vivienda' },
      { field: 'zonas', value: ['Paute'] },
      { field: 'presupuesto_max', value: 25000 },
      { field: 'pago', value: 'crédito pre-aprobado' },
    ]).profile;
    const once = upsertAssistantBlock(manual, p1, NOW);
    expect(once.startsWith(manual)).toBe(true);
    expect(once).toContain(BLOCK_START);
    expect(once).toContain('Busca terreno para vivienda en Paute');
    expect(once).toContain('crédito pre-aprobado');

    const p2 = mergeProfile(p1, [{ field: 'zonas', value: 'Gualaceo' }]).profile;
    const twice = upsertAssistantBlock(once, p2, NOW);
    expect(twice.startsWith(manual)).toBe(true);
    expect(twice.split(BLOCK_START)).toHaveLength(2);
    expect(twice.split(BLOCK_END)).toHaveLength(2);
    expect(twice).toContain('Paute, Gualaceo');
  });
});

describe('restricciones de contacto', () => {
  it('agrega una entrada fechada a las notas sin borrar y sin duplicar', () => {
    const n1 = appendAssistantNote(
      'Nota previa del asesor.',
      'no llamar en la tarde entre semana; llamar solo fines de semana',
      'entre semana en la tarde no puedo, mejor el sábado',
      NOW,
    );
    expect(n1).toMatch(/^Nota previa del asesor\.\n\[Asistente 08\/11\/2026\] Restricción de contacto: no llamar en la tarde/);
    expect(appendAssistantNote(n1, 'no llamar en la tarde entre semana; llamar solo fines de semana', null, NOW)).toBe(n1);
  });

  it('limpia la versión estructurada y genera el resumen para el traspaso', () => {
    const p = sanitizePreferences({
      no_contact_windows: [{ days: [1, 2, 3, 4, 5], from: '12:00', to: '19:00' }, { days: [9], from: 'x', to: 'y' }],
      allowed_days: [6, 7, 9],
      preferred_channel: 'whatsapp',
      evil: 'x',
    });
    expect(p).toEqual({
      no_contact_windows: [{ days: [1, 2, 3, 4, 5], from: '12:00', to: '19:00' }],
      allowed_days: [6, 7],
      preferred_channel: 'whatsapp',
    });
    expect(preferencesSummary(p)).toBe(
      '⚠️ solo sáb, dom; no contactar lun, mar, mié, jue, vie 12:00–19:00; prefiere whatsapp',
    );
  });
});
