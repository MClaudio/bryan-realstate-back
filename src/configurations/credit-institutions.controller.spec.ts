import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreditInstitutionsController } from './credit-institutions.controller';
import {
  CreateCreditInstitutionDto,
  MAX_ACTIVE_INSTITUTIONS,
  UpdateCreditInstitutionDto,
} from './dto/credit-institution.dto';

const req = { user: { userId: 'user-1' } };
const ID = '11111111-1111-4111-8111-111111111111';

const makeWorld = (
  over: {
    duplicate?: object | null;
    activeCount?: number;
    current?: object | null;
  } = {},
) => {
  const creditInstitution = {
    findMany: jest.fn(async () => []),
    findFirst: jest.fn(async () => over.duplicate ?? null),
    findUnique: jest.fn(async () =>
      over.current === undefined ? { id: ID, isActive: true } : over.current,
    ),
    count: jest.fn(async () => over.activeCount ?? 0),
    create: jest.fn(async ({ data }: { data: object }) => data),
    update: jest.fn(async ({ data }: { data: object }) => data),
    delete: jest.fn(async () => ({})),
  };
  return {
    creditInstitution,
    controller: new CreditInstitutionsController({ creditInstitution } as never),
  };
};

describe('CreditInstitutionsController', () => {
  it('crea la institución y registra quién la cargó', async () => {
    const { controller, creditInstitution } = makeWorld();
    await controller.create(req, { name: 'Cooperativa A', interestRate: 9.5 });
    expect(creditInstitution.create).toHaveBeenCalledWith({
      data: { name: 'Cooperativa A', interestRate: 9.5, updatedById: 'user-1' },
    });
  });

  it('no permite dos instituciones con el mismo nombre', async () => {
    const { controller, creditInstitution } = makeWorld({
      duplicate: { id: 'otra' },
    });
    await expect(
      controller.create(req, { name: 'cooperativa a' }),
    ).rejects.toThrow(BadRequestException);
    expect(creditInstitution.create).not.toHaveBeenCalled();
  });

  it('al editar no se compara consigo misma', async () => {
    const { controller, creditInstitution } = makeWorld();
    await controller.update(req, ID, { name: 'Cooperativa A' });
    expect(creditInstitution.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          name: { equals: 'Cooperativa A', mode: 'insensitive' },
          id: { not: ID },
        },
      }),
    );
  });

  it('una tasa null al editar la borra', async () => {
    const { controller, creditInstitution } = makeWorld();
    await controller.update(req, ID, { interestRate: null });
    expect(creditInstitution.update).toHaveBeenCalledWith({
      where: { id: ID },
      data: { interestRate: null, updatedById: 'user-1' },
    });
  });

  it('limita las activas, porque el auditor no ve más', async () => {
    const full = { activeCount: MAX_ACTIVE_INSTITUTIONS };
    await expect(
      makeWorld(full).controller.create(req, { name: 'Banco B' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      makeWorld({
        ...full,
        current: { id: ID, isActive: false },
      }).controller.update(req, ID, { isActive: true }),
    ).rejects.toThrow(BadRequestException);
    // Inactiva, o editar una que ya estaba activa: sí se puede.
    await makeWorld(full).controller.create(req, {
      name: 'Banco B',
      isActive: false,
    });
    await makeWorld(full).controller.update(req, ID, { isActive: true });
  });

  it('responde 404 si no existe', async () => {
    const { controller } = makeWorld({ current: null });
    await expect(controller.update(req, ID, {})).rejects.toThrow(
      NotFoundException,
    );
    await expect(controller.remove(ID)).rejects.toThrow(NotFoundException);
  });
});

describe('CreateCreditInstitutionDto', () => {
  const errors = (body: object, cls: new () => object = CreateCreditInstitutionDto) =>
    validateSync(plainToInstance(cls, body)).map((e) => e.property);

  it('acepta tasa con 2 decimales, vacía u omitida', () => {
    expect(errors({ name: 'Banco B', interestRate: 8.95 })).toEqual([]);
    expect(errors({ name: 'Banco B', interestRate: null })).toEqual([]);
    expect(errors({ name: 'Banco B' })).toEqual([]);
  });

  it.each([0, -1, 100.5, 9.555, '9'])('rechaza la tasa %p', (interestRate) => {
    expect(errors({ name: 'Banco B', interestRate })).toEqual(['interestRate']);
  });

  it('el porcentaje que financia es opcional y va de 1 a 100', () => {
    expect(errors({ name: 'Banco B', financingPercent: 70 })).toEqual([]);
    expect(errors({ name: 'Banco B', financingPercent: null })).toEqual([]);
    for (const financingPercent of [0, 101, 70.555, '70'])
      expect(errors({ name: 'Banco B', financingPercent })).toEqual(['financingPercent']);
  });

  it('recorta el nombre y no acepta uno en blanco', () => {
    expect(errors({ name: '   ' })).toEqual(['name']);
    expect(
      plainToInstance(CreateCreditInstitutionDto, { name: '  Banco B ' }).name,
    ).toBe('Banco B');
  });

  it('guarda las condiciones en blanco como null y limita su largo', () => {
    expect(
      plainToInstance(CreateCreditInstitutionDto, {
        name: 'Banco B',
        conditions: '  ',
      }).conditions,
    ).toBeNull();
    expect(errors({ name: 'Banco B', conditions: 'x'.repeat(1501) })).toEqual([
      'conditions',
    ]);
  });

  it('al editar el nombre es opcional, pero no puede ser null', () => {
    expect(errors({ interestRate: 9 }, UpdateCreditInstitutionDto)).toEqual([]);
    expect(errors({ name: null }, UpdateCreditInstitutionDto)).toEqual(['name']);
  });
});
