"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleCalendarService = exports.AGENDA_TIME_ZONE = exports.AGENDA_CALENDAR_ID = void 0;
const common_1 = require("@nestjs/common");
const googleapis_1 = require("googleapis");
const google_auth_service_1 = require("../google-auth/google-auth.service");
exports.AGENDA_CALENDAR_ID = 'primary';
exports.AGENDA_TIME_ZONE = 'America/Guayaquil';
let GoogleCalendarService = class GoogleCalendarService {
    googleAuth;
    constructor(googleAuth) {
        this.googleAuth = googleAuth;
    }
    async freeBusy(timeMin, timeMax) {
        const calendar = await this.getCalendarClient();
        const response = await this.googleAuth.withRetry(() => calendar.freebusy.query({
            requestBody: {
                timeMin: timeMin.toISOString(),
                timeMax: timeMax.toISOString(),
                timeZone: exports.AGENDA_TIME_ZONE,
                items: [{ id: exports.AGENDA_CALENDAR_ID }],
            },
        }));
        const busy = response.data.calendars?.[exports.AGENDA_CALENDAR_ID]?.busy ?? [];
        return busy
            .filter((slot) => Boolean(slot.start && slot.end))
            .map((slot) => ({ start: slot.start, end: slot.end }));
    }
    async listEvents(timeMin, timeMax) {
        const calendar = await this.getCalendarClient();
        const response = await this.googleAuth.withRetry(() => calendar.events.list({
            calendarId: exports.AGENDA_CALENDAR_ID,
            timeMin: timeMin.toISOString(),
            timeMax: timeMax.toISOString(),
            singleEvents: true,
            orderBy: 'startTime',
        }));
        return response.data.items ?? [];
    }
    async createEvent(input) {
        const calendar = await this.getCalendarClient();
        const response = await this.googleAuth.withRetry(() => calendar.events.insert({
            calendarId: exports.AGENDA_CALENDAR_ID,
            requestBody: {
                summary: input.summary,
                description: input.description,
                location: input.location,
                start: { dateTime: input.start.toISOString(), timeZone: exports.AGENDA_TIME_ZONE },
                end: { dateTime: input.end.toISOString(), timeZone: exports.AGENDA_TIME_ZONE },
                attendees: input.attendees?.map((email) => ({ email })),
            },
        }));
        if (!response.data.id) {
            throw new Error('Google no devolvió el id del evento creado');
        }
        return { id: response.data.id, htmlLink: response.data.htmlLink ?? null };
    }
    async updateEvent(eventId, input) {
        const calendar = await this.getCalendarClient();
        const response = await this.googleAuth.withRetry(() => calendar.events.patch({
            calendarId: exports.AGENDA_CALENDAR_ID,
            eventId,
            requestBody: {
                summary: input.summary,
                description: input.description,
                location: input.location,
                start: { dateTime: input.start.toISOString(), timeZone: exports.AGENDA_TIME_ZONE },
                end: { dateTime: input.end.toISOString(), timeZone: exports.AGENDA_TIME_ZONE },
            },
        }));
        return { id: response.data.id ?? eventId };
    }
    async deleteEvent(eventId) {
        const calendar = await this.getCalendarClient();
        try {
            await this.googleAuth.withRetry(() => calendar.events.delete({ calendarId: exports.AGENDA_CALENDAR_ID, eventId }));
            return { deleted: true, alreadyGone: false };
        }
        catch (error) {
            const status = error?.code ??
                error?.response?.status;
            if (status === 404 || status === 410) {
                return { deleted: false, alreadyGone: true };
            }
            throw error;
        }
    }
    async getCalendarClient() {
        const oauthClient = await this.googleAuth.getAuthorizedClient();
        return googleapis_1.google.calendar({ version: 'v3', auth: oauthClient });
    }
};
exports.GoogleCalendarService = GoogleCalendarService;
exports.GoogleCalendarService = GoogleCalendarService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [google_auth_service_1.GoogleAuthService])
], GoogleCalendarService);
//# sourceMappingURL=google-calendar.service.js.map