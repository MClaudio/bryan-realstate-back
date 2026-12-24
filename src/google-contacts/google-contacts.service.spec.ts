const people = {
  createContact: jest.fn(),
  updateContact: jest.fn(),
  get: jest.fn(),
  connections: { list: jest.fn() },
};

jest.mock('googleapis', () => ({ google: { people: () => ({ people }) } }));

import { GoogleContactsService } from './google-contacts.service';

describe('GoogleContactsService: contactos sin apellido', () => {
  const auth = {
    getAuthorizedClient: jest.fn(async () => ({})),
    withRetry: jest.fn((fn: () => unknown) => fn()),
  };
  const service = new GoogleContactsService(auth as never);
  const phone = '+593984855544';

  beforeEach(() => {
    jest.clearAllMocks();
    const echo = async ({ requestBody }: any) => ({ data: { resourceName: 'people/1', ...requestBody } });
    people.createContact.mockImplementation(echo);
    people.updateContact.mockImplementation(echo);
    people.get.mockResolvedValue({ data: { etag: 'e1' } });
  });

  const sentName = (mock: jest.Mock) => mock.mock.calls[0][0].requestBody.names[0];

  it('no inventa "Nombre" como apellido al crear', async () => {
    await service.createContact({ firstName: 'Bryan', lastName: '', phone });
    expect(sentName(people.createContact)).toEqual({ givenName: 'Bryan', familyName: '', displayName: 'Bryan' });
  });

  it('no inventa "Nombre" como apellido al actualizar', async () => {
    await service.updateContact('people/1', { firstName: 'Bryan', lastName: '', phone });
    expect(sentName(people.updateContact)).toEqual({ givenName: 'Bryan', familyName: '', displayName: 'Bryan' });
  });

  it('usa "Sin Nombre" solo cuando no hay ni nombre ni apellido', async () => {
    await service.createContact({ firstName: '', lastName: null, phone });
    expect(sentName(people.createContact)).toMatchObject({ givenName: 'Sin', familyName: 'Nombre' });
  });

  it('conserva el apellido real', async () => {
    await service.createContact({ firstName: 'Bryan', lastName: 'Pérez', phone });
    expect(sentName(people.createContact)).toMatchObject({ givenName: 'Bryan', familyName: 'Pérez' });
  });

  it('al leer, quita el "Nombre" que quedó guardado en Google', async () => {
    const person = (givenName: string, familyName: string) => ({
      names: [{ givenName, familyName, displayName: `${givenName} ${familyName}` }],
    });
    people.connections.list.mockResolvedValue({
      data: { connections: [person('Bryan', 'Nombre'), person('Sin', 'Nombre'), person('Ana', 'Pérez')] },
    });

    const contacts = await service.listAllContacts();

    expect(contacts.map(({ firstName, lastName, fullName }) => [firstName, lastName, fullName])).toEqual([
      ['Bryan', null, 'Bryan'],
      ['Sin', 'Nombre', 'Sin Nombre'],
      ['Ana', 'Pérez', 'Ana Pérez'],
    ]);
  });
});
