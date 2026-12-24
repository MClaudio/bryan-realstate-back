import { LeadStage } from '@prisma/client';
import { AttentionFacts, attentionOf } from './lead-attention';

const now = new Date('2026-12-23T20:00:00Z');
const ago = (hours: number) => new Date(now.getTime() - hours * 3600_000);
const facts = (over: Partial<AttentionFacts> = {}): AttentionFacts => ({
  leadId: 'l1',
  stage: LeadStage.CONTACTADO,
  firstContactAt: ago(10),
  firstResponseAt: ago(9),
  followupsStopped: false,
  lastDirection: 'OUT',
  lastMessageAt: ago(3),
  lastResolved: false,
  clientWrote: true,
  appointmentAt: null,
  ...over,
});
const answered = { paused: true, pending: false, waitingSince: null };

describe('attentionOf', () => {
  it('el asistente respondió y el cliente lleva más de 2 h callado: hay que retomarlo', () => {
    expect(attentionOf(facts(), null, now)).toEqual({
      kind: 'RETOMAR',
      since: ago(3),
    });
  });

  it('con el asistente pausado y ya contestado también se retoma', () => {
    expect(attentionOf(facts(), answered, now)?.kind).toBe('RETOMAR');
  });

  it('antes de 2 h no se marca', () => {
    expect(
      attentionOf(facts({ lastMessageAt: ago(1.9) }), null, now),
    ).toBeNull();
  });

  it('un cliente que espera a un asesor se marca en cualquier etapa', () => {
    const waiting = { paused: true, pending: true, waitingSince: ago(2.5) };
    const f = facts({
      stage: LeadStage.NEGOCIACION,
      lastDirection: 'IN',
      lastMessageAt: ago(1),
    });
    expect(attentionOf(f, waiting, now)).toEqual({
      kind: 'RESPONDER',
      since: ago(2.5),
    });
  });

  it('el cliente escribió y el asistente no contestó', () => {
    const f = facts({ lastDirection: 'IN' });
    expect(attentionOf(f, null, now)?.kind).toBe('RESPONDER');
    expect(attentionOf({ ...f, lastResolved: true }, null, now)).toBeNull();
  });

  it('sin mensajes y sin primera respuesta cuenta desde el primer contacto', () => {
    const f = facts({
      lastDirection: null,
      lastMessageAt: null,
      firstResponseAt: null,
      clientWrote: false,
    });
    expect(attentionOf(f, null, now)).toEqual({
      kind: 'RESPONDER',
      since: ago(10),
    });
  });

  it.each([
    ['tiene una cita por delante', { appointmentAt: ago(-20) }],
    ['pidió no recibir seguimientos', { followupsStopped: true }],
    ['nunca escribió', { clientWrote: false }],
    ['ya está en negociación', { stage: LeadStage.NEGOCIACION }],
  ])('no se pide retomar si %s', (_, over) => {
    expect(attentionOf(facts(over), null, now)).toBeNull();
  });

  it('una cita que ya pasó no impide retomarlo', () => {
    expect(
      attentionOf(facts({ appointmentAt: ago(30) }), null, now)?.kind,
    ).toBe('RETOMAR');
  });
});
