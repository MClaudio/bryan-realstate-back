import { HumanQueueDates, humanQueueState } from './human-queue';

const at = (hhmm: string) => new Date(`2026-12-23T${hhmm}:00Z`);

const base: HumanQueueDates = {
  paused: true,
  lastClientAt: null,
  burstStartAt: null,
  lastAgentAt: null,
  lastReactivatedAt: null,
  lastBotBeforePauseAt: null,
  lastHandoffAt: null,
};
const NOT_PENDING = { pending: false, awaitingHandoff: false, waitingSince: null };

describe('humanQueueState', () => {
  it('traspaso sin contestar: pendiente aunque el asistente siga activo', () => {
    expect(
      humanQueueState({
        ...base,
        paused: false,
        lastClientAt: at('10:00'),
        burstStartAt: at('09:58'),
        lastHandoffAt: at('10:01'),
      }),
    ).toEqual({ pending: true, awaitingHandoff: true, waitingSince: at('09:58') });
  });

  it('el asistente siguió conversando tras el traspaso: la espera cuenta desde el traspaso', () => {
    expect(
      humanQueueState({
        ...base,
        paused: false,
        lastClientAt: at('11:00'),
        burstStartAt: at('11:00'),
        lastHandoffAt: at('10:01'),
      }),
    ).toEqual({ pending: true, awaitingHandoff: true, waitingSince: at('10:01') });
  });

  it('pausar a mano no da por contestado un traspaso, aunque el asistente haya escrito después', () => {
    expect(
      humanQueueState({
        ...base,
        lastClientAt: at('11:00'),
        burstStartAt: at('11:00'),
        lastHandoffAt: at('10:01'),
        lastBotBeforePauseAt: at('11:01'),
      }),
    ).toEqual({ pending: true, awaitingHandoff: true, waitingSince: at('10:01') });
  });

  it('el asesor contestó después del traspaso: no está pendiente', () => {
    expect(
      humanQueueState({
        ...base,
        lastClientAt: at('10:00'),
        burstStartAt: at('10:00'),
        lastHandoffAt: at('10:01'),
        lastAgentAt: at('10:30'),
      }),
    ).toEqual(NOT_PENDING);
  });

  it('el cliente vuelve a escribir tras el asesor: pendiente desde su primer mensaje sin respuesta', () => {
    expect(
      humanQueueState({
        ...base,
        lastClientAt: at('12:10'),
        burstStartAt: at('12:00'),
        lastHandoffAt: at('10:01'),
        lastAgentAt: at('10:30'),
      }),
    ).toEqual({ pending: true, awaitingHandoff: false, waitingSince: at('12:00') });
  });

  it('pausa cuando el bot ya había contestado: no está pendiente', () => {
    expect(
      humanQueueState({
        ...base,
        lastClientAt: at('10:00'),
        burstStartAt: at('10:00'),
        lastBotBeforePauseAt: at('10:01'),
      }),
    ).toEqual(NOT_PENDING);
  });

  it('pausa con el último mensaje del cliente sin contestar: pendiente', () => {
    expect(
      humanQueueState({
        ...base,
        lastClientAt: at('10:05'),
        burstStartAt: at('10:05'),
        lastBotBeforePauseAt: at('10:01'),
      }),
    ).toEqual({ pending: true, awaitingHandoff: false, waitingSince: at('10:05') });
  });

  it('reactivar el asistente da por atendido el traspaso anterior', () => {
    const reactivated = { ...base, lastHandoffAt: at('08:00'), lastReactivatedAt: at('09:00') };
    expect(
      humanQueueState({ ...reactivated, paused: false, lastClientAt: at('10:00'), burstStartAt: at('10:00') }),
    ).toEqual(NOT_PENDING);
    expect(
      humanQueueState({ ...reactivated, lastClientAt: at('10:00'), burstStartAt: at('10:00') }),
    ).toEqual({ pending: true, awaitingHandoff: false, waitingSince: at('10:00') });
  });

  it('sin mensajes del cliente por contestar (nunca escribió, o se resolvió en Chatwoot): no está pendiente', () => {
    expect(humanQueueState({ ...base, lastHandoffAt: at('10:00') })).toEqual(NOT_PENDING);
  });
});
