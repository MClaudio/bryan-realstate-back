import { Injectable } from '@nestjs/common';
import { google, people_v1 } from 'googleapis';
import { GoogleAuthService } from '../google-auth/google-auth.service';
import { normalizeEmail, normalizePhone } from '../sync-contacts/utils/contact-normalization';
import { formatPhoneNumber } from '../utils/phoneFormatter';

export interface GoogleContactPayload {
  googleContactId?: string | null;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  biography?: string | null;
  /** Todos los teléfonos/emails del contacto (el primero coincide con phone/email). */
  phones?: string[];
  emails?: string[];
  /** YYYY-MM-DD (o --MM-DD si Google no tiene año). */
  birthday?: string | null;
  address?: string | null;
  organization?: string | null;
}

const PERSON_FIELDS = 'names,emailAddresses,phoneNumbers,biographies,birthdays,addresses,organizations,metadata';

/** "Sin Nombre" solo si faltan los dos: si falta el apellido, se envía vacío (nunca "Bryan Nombre"). */
const toGoogleName = (contact: GoogleContactPayload): { firstName: string; lastName: string } => {
  const firstName = contact.firstName?.trim() ?? '';
  const lastName = contact.lastName?.trim() ?? '';
  return firstName || lastName ? { firstName, lastName } : { firstName: 'Sin', lastName: 'Nombre' };
};

/**
 * Operaciones sobre Google Contacts (People API). La autenticación
 * (OAuth, scopes, renovación de tokens) vive en GoogleAuthService.
 */
@Injectable()
export class GoogleContactsService {
  constructor(private readonly googleAuth: GoogleAuthService) {}

  // Delegados de sesión: los usan los endpoints /sync/google-* y el cron.
  getAuthorizationUrl(): string {
    return this.googleAuth.getAuthorizationUrl();
  }

  exchangeCodeForTokens(code: string) {
    return this.googleAuth.exchangeCodeForTokens(code);
  }

  getTokenStatus() {
    return this.googleAuth.getTokenStatus();
  }

  ensureFreshToken() {
    return this.googleAuth.ensureFreshToken();
  }

  disconnect() {
    return this.googleAuth.disconnect();
  }

  async listAllContacts(): Promise<GoogleContactPayload[]> {
    const people = await this.getPeopleClient();
    const contacts: GoogleContactPayload[] = [];
    let pageToken: string | undefined;

    do {
      const response = await this.googleAuth.withRetry(() =>
        people.people.connections.list({
          resourceName: 'people/me',
          personFields: PERSON_FIELDS,
          pageSize: 1000,
          pageToken,
          sortOrder: 'FIRST_NAME_ASCENDING',
        }),
      );

      const connections = response.data.connections ?? [];
      for (const person of connections) {
        contacts.push(this.mapPerson(person));
      }

      pageToken = response.data.nextPageToken ?? undefined;
    } while (pageToken);

    return contacts;
  }

  async findDuplicateContactByEmailOrPhone(email?: string | null, phone?: string | null) {
    const normalizedEmail = normalizeEmail(email);
    const normalizedPhone = normalizePhone(phone);

    if (!normalizedEmail && !normalizedPhone) {
      return null;
    }

    const people = await this.getPeopleClient();
    const queries = [normalizedEmail, normalizedPhone].filter(Boolean) as string[];

    for (const query of queries) {
      const response = await this.googleAuth.withRetry(() =>
        people.people.searchContacts({
          query,
          readMask: PERSON_FIELDS,
          pageSize: 30,
        }),
      );

      const results = response.data.results ?? [];
      const exactMatch = results.find((result) => {
        const person = result.person;
        if (!person) return false;

        const personEmail = normalizeEmail(person.emailAddresses?.[0]?.value ?? null);
        const personPhone = normalizePhone(person.phoneNumbers?.[0]?.value ?? null);

        if (normalizedEmail && personEmail === normalizedEmail) return true;
        if (normalizedPhone && personPhone === normalizedPhone) return true;

        return false;
      });

      if (exactMatch?.person) {
        return this.mapPerson(exactMatch.person);
      }
    }

    return null;
  }

  async createContact(contact: GoogleContactPayload): Promise<GoogleContactPayload> {
    const people = await this.getPeopleClient();

    const { firstName, lastName } = toGoogleName(contact);
    const email = normalizeEmail(contact.email);
    const rawPhone = contact.phone?.trim() ?? null;
    const phone = rawPhone
      ? (() => {
          const { formatted, isValid } = formatPhoneNumber(rawPhone);
          return isValid ? formatted : null;
        })()
      : null;

    const created = await this.googleAuth.withRetry(() =>
      people.people.createContact({
        requestBody: {
          names: [
            {
              givenName: firstName,
              familyName: lastName,
              displayName: `${firstName} ${lastName}`.trim(),
            },
          ],
          emailAddresses: email ? [{ value: email }] : undefined,
          phoneNumbers: phone ? [{ value: phone }] : undefined,
          biographies: contact.biography ? [{ value: contact.biography, contentType: 'TEXT_PLAIN' }] : undefined,
        },
      }),
    );

    return this.mapPerson(created.data);
  }

  async updateContact(
    googleContactId: string,
    contact: GoogleContactPayload,
  ): Promise<GoogleContactPayload> {
    const people = await this.getPeopleClient();

    // Get current etag (required by People API for updates)
    const current = await this.googleAuth.withRetry(() =>
      people.people.get({
        resourceName: googleContactId,
        personFields: PERSON_FIELDS,
      }),
    );

    const etag = current.data.etag;
    const { firstName, lastName } = toGoogleName(contact);
    const email = normalizeEmail(contact.email);
    const rawPhone = contact.phone?.trim() ?? null;
    const phone = rawPhone
      ? (() => {
          const { formatted, isValid } = formatPhoneNumber(rawPhone);
          return isValid ? formatted : null;
        })()
      : null;

    const updatePersonFields = ['names', 'emailAddresses', 'phoneNumbers', 'biographies'];
    const requestBody: people_v1.Schema$Person = {
      etag,
      names: [
        {
          givenName: firstName,
          familyName: lastName,
          displayName: `${firstName} ${lastName}`.trim(),
        },
      ],
      emailAddresses: email ? [{ value: email }] : [],
      phoneNumbers: phone ? [{ value: phone }] : [],
      biographies: contact.biography ? [{ value: contact.biography, contentType: 'TEXT_PLAIN' }] : [],
    };

    // Cumpleaños y dirección solo se tocan si se envían explícitamente,
    // para no borrarlos desde flujos que no los manejan.
    if (contact.birthday !== undefined) {
      const date = this.toGoogleDate(contact.birthday);
      updatePersonFields.push('birthdays');
      requestBody.birthdays = date ? [{ date }] : [];
    }
    if (contact.address !== undefined) {
      updatePersonFields.push('addresses');
      requestBody.addresses = contact.address?.trim()
        ? [{ formattedValue: contact.address.trim(), streetAddress: contact.address.trim() }]
        : [];
    }

    const updated = await this.googleAuth.withRetry(() =>
      people.people.updateContact({
        resourceName: googleContactId,
        updatePersonFields: updatePersonFields.join(','),
        requestBody,
      }),
    );

    return this.mapPerson(updated.data);
  }

  private async getPeopleClient() {
    const oauthClient = await this.googleAuth.getAuthorizedClient();
    return google.people({ version: 'v1', auth: oauthClient });
  }

  private mapPerson(person: people_v1.Schema$Person): GoogleContactPayload {
    const firstName = person.names?.[0]?.givenName ?? null;
    const familyName = person.names?.[0]?.familyName ?? null;
    // Versiones anteriores guardaban en Google el apellido "Nombre" cuando faltaba: no debe volver a la BD.
    const hasFakeLastName = !!firstName && firstName !== 'Sin' && familyName === 'Nombre';
    const lastName = hasFakeLastName ? null : familyName;
    const fullName = hasFakeLastName
      ? firstName
      : person.names?.[0]?.displayName ?? (`${firstName ?? ''} ${lastName ?? ''}`.trim() || null);
    const phones = (person.phoneNumbers ?? [])
      .map((item) => item.value?.trim())
      .filter((value): value is string => Boolean(value));
    const emails = (person.emailAddresses ?? [])
      .map((item) => normalizeEmail(item.value ?? null))
      .filter((value): value is string => Boolean(value));
    const rawPhone = phones[0] ?? null;
    const birthdayDate = person.birthdays?.find((b) => b.date)?.date;
    const address = person.addresses?.[0];

    return {
      googleContactId: person.resourceName ?? null,
      firstName,
      lastName,
      fullName,
      email: normalizeEmail(person.emailAddresses?.[0]?.value ?? null),
      // Keep the original international representation from Google (+country code)
      // so cron can apply formatPhoneNumber consistently without losing country info.
      phone: rawPhone,
      biography: person.biographies?.[0]?.value?.trim() || null,
      phones,
      emails,
      birthday: birthdayDate ? this.fromGoogleDate(birthdayDate) : person.birthdays?.[0]?.text?.trim() || null,
      address:
        address?.formattedValue?.trim() ||
        [address?.streetAddress, address?.city, address?.region, address?.country]
          .filter(Boolean)
          .join(', ') ||
        null,
      organization:
        [person.organizations?.[0]?.name, person.organizations?.[0]?.title].filter(Boolean).join(' - ') || null,
    };
  }

  private fromGoogleDate(date: people_v1.Schema$Date): string | null {
    if (!date.month || !date.day) return null;
    const mm = String(date.month).padStart(2, '0');
    const dd = String(date.day).padStart(2, '0');
    return date.year ? `${date.year}-${mm}-${dd}` : `--${mm}-${dd}`;
  }

  private toGoogleDate(value?: string | null): people_v1.Schema$Date | null {
    const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  }
}
