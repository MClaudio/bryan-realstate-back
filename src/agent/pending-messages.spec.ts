import {
  signConversationToken,
  verifyConversationToken,
} from './conversation-token';
import { silencedMessageIds, splitPending } from './pending-messages';

let clock = 0;
const m = (id: string, senderType: 'CONTACT' | 'BOT' | 'AGENT') => ({
  id,
  senderType,
  direction: senderType === 'CONTACT' ? ('IN' as const) : ('OUT' as const),
  sentAt: new Date(1_700_000_000_000 + ++clock * 1000),
});
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe('mensajes por responder cuando el asistente dejó una pregunta a un asesor', () => {
  it('la pregunta pendiente no reaparece y la siguiente sí se atiende', () => {
    const history = [m('q1', 'CONTACT'), m('q2', 'CONTACT')];
    const r = splitPending(history, new Set(['q1']));
    expect(ids(r.pending)).toEqual(['q2']);
    expect([...r.waitingAdvisor]).toEqual(['q1']);
  });

  it('sin mensajes nuevos no queda nada por responder', () => {
    expect(splitPending([m('q1', 'CONTACT')], new Set(['q1'])).pending).toEqual(
      [],
    );
  });

  it('un mensaje que llegó mientras el asistente pensaba no se da por atendido', () => {
    // El token del turno solo llevaba q1; q2 entró antes de que se registrara el traspaso.
    const history = [m('b0', 'BOT'), m('q1', 'CONTACT'), m('q2', 'CONTACT')];
    const silenced = silencedMessageIds([
      { detail: { sinRespuesta: true, mensajes: ['q1'] } },
    ]);
    expect(ids(splitPending(history, silenced).pending)).toEqual(['q2']);
  });

  it('lo que escribe mientras se le envían las fotos no se da por atendido', () => {
    const history = [
      m('q1', 'CONTACT'),
      m('b1', 'BOT'),
      { ...m('f1', 'BOT'), content: '[image]' },
      m('q2', 'CONTACT'),
      { ...m('f2', 'BOT'), content: '[image]' },
    ];
    expect(ids(splitPending(history, new Set()).pending)).toEqual(['q2']);
  });

  it('sigue marcada aunque el asistente responda otra cosa, hasta que escriba un asesor', () => {
    const history = [m('q1', 'CONTACT'), m('q2', 'CONTACT'), m('b1', 'BOT')];
    const silenced = new Set(['q1']);
    expect([...splitPending(history, silenced).waitingAdvisor]).toEqual(['q1']);
    history.push(m('a1', 'AGENT'));
    expect(splitPending(history, silenced).waitingAdvisor.size).toBe(0);
  });

  it('sin traspasos funciona como siempre: lo posterior al último mensaje enviado', () => {
    const history = [m('q1', 'CONTACT'), m('b1', 'BOT'), m('q2', 'CONTACT')];
    expect(ids(splitPending(history, new Set()).pending)).toEqual(['q2']);
  });

  it('lo que quedó sin responder en un lead ya cerrado no se retoma en el nuevo', () => {
    const history = [m('vender', 'CONTACT'), m('comprar', 'CONTACT')];
    expect(
      ids(splitPending(history, new Set(), history[0].sentAt).pending),
    ).toEqual(['comprar']);
  });

  it('solo cuentan los traspasos sin respuesta y tolera eventos antiguos sin ids', () => {
    expect(
      silencedMessageIds([
        { detail: null },
        { detail: { motivo: 'queja', mensajes: ['x'] } },
        { detail: { sinRespuesta: true, pregunta: 'antiguo' } },
      ]).size,
    ).toBe(0);
  });

  it('el token de la conversación lleva los mensajes del turno', () => {
    const token = signConversationToken('s', 'lead', 'conv', ['q1', 'q2']);
    expect(verifyConversationToken('s', token)).toMatchObject({
      lid: 'lead',
      cid: 'conv',
      mids: ['q1', 'q2'],
    });
    expect(
      verifyConversationToken('s', signConversationToken('s', 'l', 'c')).mids,
    ).toBeUndefined();
  });
});

describe('mensajes que llegan mientras el asistente redacta', () => {
  const at = (s: number) => new Date(1_700_000_000_000 + s * 1000);
  const msg = (
    id: string,
    senderType: 'CONTACT' | 'BOT' | 'AGENT',
    sent: number,
    created = sent,
  ) => ({
    id,
    senderType,
    direction: senderType === 'CONTACT' ? ('IN' as const) : ('OUT' as const),
    sentAt: at(sent),
    createdAt: at(created),
  });
  // Leyó "Gracias", y la consulta entró antes de que saliera la despedida.
  const history = [
    msg('gracias', 'CONTACT', 0, 1),
    msg('consulta', 'CONTACT', 22, 23),
    msg('despedida', 'BOT', 27),
  ];
  const turn = { readUpTo: at(1), endedAt: at(28) };

  it('siguen por responder aunque la respuesta al anterior haya salido después', () => {
    const r = splitPending(history, new Set(), null, turn);
    expect(ids(r.pending)).toEqual(['consulta']);
  });

  it('una vez leídos y respondidos no se repiten', () => {
    const next = { readUpTo: at(27), endedAt: at(60) };
    const r = splitPending(
      [...history, msg('respuesta', 'BOT', 55)],
      new Set(),
      null,
      next,
    );
    expect(r.pending).toEqual([]);
  });

  it('si después escribió un asesor, ya no le toca al asistente', () => {
    const r = splitPending(
      [...history, msg('asesor', 'AGENT', 40)],
      new Set(),
      null,
      turn,
    );
    expect(r.pending).toEqual([]);
  });

  it('lo que respondió otro servicio después del turno no se retoma', () => {
    // Un botón de un aviso lo contesta el sistema, sin pasar por el asistente.
    const r = splitPending(
      [
        ...history.filter((m) => m.id !== 'consulta'),
        msg('boton', 'CONTACT', 100),
        msg('acuse', 'BOT', 101),
      ],
      new Set(),
      null,
      turn,
    );
    expect(r.pending).toEqual([]);
  });

  it('los que quedaron a cargo de un asesor siguen fuera', () => {
    const r = splitPending(history, new Set(['consulta']), null, turn);
    expect(r.pending).toEqual([]);
  });
});
