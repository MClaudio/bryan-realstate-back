import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  BookAppointmentDto,
  MediaRequestDto,
  PropertyDetailDto,
  RegisterAppointmentDto,
} from './agent-tools.dto';

/**
 * El código se arma con el sector completo ("Gual-Sector…-77"): no hay un largo corto que valga para todos.
 * Rechazarlo aquí deja al asistente sin la ficha, las fotos, el video y la visita de esa propiedad.
 */
const LONG_CODE =
  'Gual-SectorElMirador,ComunidaddeLasFlores,ParroquiaSantaMarianita-77';
const conversationToken = 'x'.repeat(40);

const errorsOf = <T extends object>(cls: new () => T, body: object) =>
  validateSync(plainToInstance(cls, { conversationToken, ...body })).map(
    (e) => e.property,
  );

describe('herramientas del agente: código largo de propiedad', () => {
  it.each(['fotos', 'video'])('acepta pedir %s', (tipo) => {
    expect(errorsOf(MediaRequestDto, { codigo: LONG_CODE, tipo })).toEqual([]);
  });

  it('acepta pedir la ficha', () => {
    expect(errorsOf(PropertyDetailDto, { codigo: LONG_CODE })).toEqual([]);
  });

  it('acepta agendar y registrar la visita', () => {
    const at = '2026-12-30T14:00:00.000Z';
    expect(
      errorsOf(BookAppointmentDto, { codigo: LONG_CODE, inicio: at }),
    ).toEqual([]);
    expect(
      errorsOf(RegisterAppointmentDto, {
        googleEventId: 'evento-1',
        startsAt: at,
        endsAt: at,
        propertyCode: LONG_CODE,
      }),
    ).toEqual([]);
  });

  it('sigue rechazando un texto desmedido o vacío', () => {
    expect(errorsOf(PropertyDetailDto, { codigo: 'x'.repeat(5000) })).toEqual([
      'codigo',
    ]);
    expect(errorsOf(PropertyDetailDto, { codigo: '' })).toEqual(['codigo']);
  });
});
