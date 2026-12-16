import { LeadChannel } from '@prisma/client';
import { isGroupOrBroadcastJid, phoneFromJid, phoneTail, toE164 } from './phone';
import { findRefCode, generateRefCode } from './ref-code';
import { ecuadorWallClock, isWithinSchedule } from './schedule';

describe('phone utils', () => {
  it('normaliza números ecuatorianos a E.164', () => {
    expect(toE164('0987654321')).toBe('+593987654321');
    expect(toE164('+593 98 765 4321')).toBe('+593987654321');
    expect(toE164('123')).toBeNull();
  });

  it('extrae el teléfono del JID y descarta grupos y difusiones', () => {
    expect(phoneFromJid('593987654321@s.whatsapp.net')).toBe('+593987654321');
    expect(phoneFromJid('593987654321:12@s.whatsapp.net')).toBe('+593987654321');
    expect(phoneFromJid('120363000000@g.us')).toBeNull();
    expect(phoneFromJid('1234567890@lid')).toBeNull();
    expect(isGroupOrBroadcastJid('status@broadcast')).toBe(true);
    expect(isGroupOrBroadcastJid('120363000000@g.us')).toBe(true);
    expect(isGroupOrBroadcastJid('593987654321@s.whatsapp.net')).toBe(false);
  });

  it('compara por los últimos 9 dígitos', () => {
    expect(phoneTail('0987654321')).toBe(phoneTail('+593987654321'));
  });
});

describe('ref-code', () => {
  it('genera códigos con el prefijo del canal y los encuentra en el texto', () => {
    const code = generateRefCode(LeadChannel.TIKTOK_COMMENT);
    expect(code).toMatch(/^TK-[A-HJ-NP-Z2-9]{5}$/);
    expect(findRefCode(`hola, vengo por el código ${code.toLowerCase()} gracias`)).toBe(code);
    expect(generateRefCode(LeadChannel.FACEBOOK_COMMENT)).toMatch(/^FB-/);
    expect(generateRefCode(LeadChannel.WHATSAPP_ASESOR)).toMatch(/^WA-/);
    expect(findRefCode('sin código')).toBeNull();
  });
});

describe('schedule (hora de Ecuador, UTC-5)', () => {
  const schedule = { '1': [['09:00', '17:00']] as [string, string][], '6': [['09:00', '13:00']] as [string, string][] };

  it('convierte a la hora de pared de Ecuador', () => {
    // Lunes 10 nov 2026 14:00 UTC = 09:00 en Ecuador
    expect(ecuadorWallClock(new Date('2026-11-09T14:00:00Z'))).toMatchObject({ isoDay: 1, minutes: 540 });
  });

  it('respeta rangos y días', () => {
    expect(isWithinSchedule(schedule, new Date('2026-11-09T14:00:00Z'))).toBe(true); // lun 09:00
    expect(isWithinSchedule(schedule, new Date('2026-11-09T22:30:00Z'))).toBe(false); // lun 17:30
    expect(isWithinSchedule(schedule, new Date('2026-11-14T15:00:00Z'))).toBe(true); // sáb 10:00
    expect(isWithinSchedule(schedule, new Date('2026-11-15T15:00:00Z'))).toBe(false); // dom
    expect(isWithinSchedule(null, new Date())).toBe(false);
  });
});
