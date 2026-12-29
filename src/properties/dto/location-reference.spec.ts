import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreatePropertyDto } from './create-property.dto';
import { UpdatePropertyDto } from './update-property.dto';

describe.each([
  ['CreatePropertyDto', CreatePropertyDto],
  ['UpdatePropertyDto', UpdatePropertyDto],
])('%s: referencia de la ubicación', (_name, Dto) => {
  const check = (body: object) => {
    const dto = plainToInstance(Dto as typeof UpdatePropertyDto, body);
    const errors = validateSync(dto).filter((e) => e.property === 'locationReference');
    return { value: dto.locationReference, errors };
  };

  it('es opcional', () => {
    expect(check({})).toEqual({ value: undefined, errors: [] });
  });

  it('guarda el texto sin espacios sobrantes', () => {
    expect(check({ locationReference: '  Cerca de la escuela del Milenio ' })).toEqual({
      value: 'Cerca de la escuela del Milenio',
      errors: [],
    });
  });

  it('vacía se guarda como null, para poder borrarla', () => {
    expect(check({ locationReference: '   ' })).toEqual({ value: null, errors: [] });
  });

  it('rechaza lo que no es texto', () => {
    expect(check({ locationReference: 5 }).errors).toHaveLength(1);
  });
});
