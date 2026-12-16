import { Injectable } from '@nestjs/common';
import { calendar_v3, google } from 'googleapis';
import { GoogleAuthService } from '../google-auth/google-auth.service';

/** Calendario donde viven las visitas (la cuenta conectada en el admin). */
export const AGENDA_CALENDAR_ID = 'primary';
export const AGENDA_TIME_ZONE = 'America/Guayaquil';

export interface CalendarEventInput {
  summary: string;
  description?: string;
  location?: string;
  start: Date;
  end: Date;
  attendees?: string[];
}

export interface BusyInterval {
  start: string;
  end: string;
}

@Injectable()
export class GoogleCalendarService {
  constructor(private readonly googleAuth: GoogleAuthService) {}

  /** Intervalos ocupados del calendario entre dos instantes. */
  async freeBusy(timeMin: Date, timeMax: Date): Promise<BusyInterval[]> {
    const calendar = await this.getCalendarClient();
    const response = await this.googleAuth.withRetry(() =>
      calendar.freebusy.query({
        requestBody: {
          timeMin: timeMin.toISOString(),
          timeMax: timeMax.toISOString(),
          timeZone: AGENDA_TIME_ZONE,
          items: [{ id: AGENDA_CALENDAR_ID }],
        },
      }),
    );

    const busy = response.data.calendars?.[AGENDA_CALENDAR_ID]?.busy ?? [];
    return busy
      .filter((slot): slot is { start: string; end: string } => Boolean(slot.start && slot.end))
      .map((slot) => ({ start: slot.start, end: slot.end }));
  }

  /** Eventos individuales (sin recurrencias expandidas) ordenados por inicio. */
  async listEvents(timeMin: Date, timeMax: Date): Promise<calendar_v3.Schema$Event[]> {
    const calendar = await this.getCalendarClient();
    const response = await this.googleAuth.withRetry(() =>
      calendar.events.list({
        calendarId: AGENDA_CALENDAR_ID,
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
      }),
    );
    return response.data.items ?? [];
  }

  /** Crea un evento y devuelve su id de Google. */
  async createEvent(input: CalendarEventInput): Promise<{ id: string; htmlLink: string | null }> {
    const calendar = await this.getCalendarClient();
    const response = await this.googleAuth.withRetry(() =>
      calendar.events.insert({
        calendarId: AGENDA_CALENDAR_ID,
        requestBody: {
          summary: input.summary,
          description: input.description,
          location: input.location,
          start: { dateTime: input.start.toISOString(), timeZone: AGENDA_TIME_ZONE },
          end: { dateTime: input.end.toISOString(), timeZone: AGENDA_TIME_ZONE },
          attendees: input.attendees?.map((email) => ({ email })),
        },
      }),
    );

    if (!response.data.id) {
      throw new Error('Google no devolvió el id del evento creado');
    }
    return { id: response.data.id, htmlLink: response.data.htmlLink ?? null };
  }

  /** Actualiza un evento existente (reprogramación, cambio de agente). Lanza si Google no responde. */
  async updateEvent(eventId: string, input: CalendarEventInput): Promise<{ id: string }> {
    const calendar = await this.getCalendarClient();
    const response = await this.googleAuth.withRetry(() =>
      calendar.events.patch({
        calendarId: AGENDA_CALENDAR_ID,
        eventId,
        requestBody: {
          summary: input.summary,
          description: input.description,
          location: input.location,
          start: { dateTime: input.start.toISOString(), timeZone: AGENDA_TIME_ZONE },
          end: { dateTime: input.end.toISOString(), timeZone: AGENDA_TIME_ZONE },
        },
      }),
    );
    return { id: response.data.id ?? eventId };
  }

  /** Borra un evento. Un evento ya inexistente (404/410) se considera borrado. */
  async deleteEvent(eventId: string): Promise<{ deleted: boolean; alreadyGone: boolean }> {
    const calendar = await this.getCalendarClient();
    try {
      await this.googleAuth.withRetry(() =>
        calendar.events.delete({ calendarId: AGENDA_CALENDAR_ID, eventId }),
      );
      return { deleted: true, alreadyGone: false };
    } catch (error) {
      const status =
        (error as { code?: number })?.code ??
        (error as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 410) {
        return { deleted: false, alreadyGone: true };
      }
      throw error;
    }
  }

  private async getCalendarClient(): Promise<calendar_v3.Calendar> {
    const oauthClient = await this.googleAuth.getAuthorizedClient();
    return google.calendar({ version: 'v3', auth: oauthClient });
  }
}
