import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleContactsService } from '../google-contacts/google-contacts.service';
import { ExclusionService } from './exclusion.service';
import { ConfigService } from '@nestjs/config';
import { CronJob } from 'cron';
import { GoogleToDbSyncDto } from './dto/google-to-db-sync.dto';
import { GoogleContactSelectionDto } from './dto/google-contact-selection.dto';
import {
    buildCandidateId,
    getContactUniqueKey,
    normalizeEmail,
    normalizeNamePair,
    normalizePhone,
    splitFullName,
} from './utils/contact-normalization';
import { formatPhoneNumber } from '../utils/phoneFormatter';
import { ContactAiParserService, ParsedContact, RawContactInput } from '../ai/contact-ai-parser.service';

/** Mínimo de dígitos para intentar rescatar con IA un teléfono que libphonenumber no valida. */
const MIN_DIGITS_FOR_AI_PHONE = 7;

const hasEnoughDigitsForAi = (phone?: string | null) =>
    (phone ?? '').replace(/\D/g, '').length >= MIN_DIGITS_FOR_AI_PHONE;

interface PendingNewContact {
    selectedContact: GoogleContactSelectionDto;
    googleContactId: string | null;
    normalizedEmail: string | null;
    formattedPhone: string | null;
}

interface ExistingClientIndex {
    emails: Set<string>;
    phones: Set<string>;
    googleIds: Set<string>;
}

export interface PreviewCandidate {
    candidateId: string;
    googleContactId: string | null;
    firstName: string;
    lastName: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    biography: string | null;
    phones: string[];
    emails: string[];
    birthday: string | null;
    address: string | null;
    organization: string | null;
}

export interface GooglePreviewResponse {
    contacts: PreviewCandidate[];
    summary: {
        totalFromGoogle: number;
        candidates: number;
        skippedWithoutIdentifier: number;
        skippedWithoutPhone: number;
        skippedDuplicates: number;
        skippedExcluded: number;
    };
    lastSyncAt: Date | null;
}

@Injectable()
export class SyncContactsService implements OnModuleInit {
    private readonly logger = new Logger(SyncContactsService.name);
    private readonly cronJobName = 'google-contacts-to-db-sync';
    private readonly keepAliveCronJobName = 'google-token-keepalive';

    constructor(
        private readonly prisma: PrismaService,
        private readonly googleContactsService: GoogleContactsService,
        private readonly exclusionService: ExclusionService,
        private readonly configService: ConfigService,
        private readonly schedulerRegistry: SchedulerRegistry,
        private readonly contactAiParser: ContactAiParserService,
    ) { }

    onModuleInit() {
        const cronExpression = this.configService.get<string>('CONTACTS_SYNC_CRON') ?? '0 */6 * * *';
        const timezone = this.configService.get<string>('TZ') ?? 'America/Guayaquil';

        if (this.schedulerRegistry.doesExist('cron', this.cronJobName)) {
            this.schedulerRegistry.deleteCronJob(this.cronJobName);
        }

        const job = new CronJob(cronExpression, () => {
            void this.syncGoogleToDbCron();
        }, null, false, timezone);

        this.schedulerRegistry.addCronJob(this.cronJobName, job);
        job.start();

        this.logger.log(
            `Cron job '${this.cronJobName}' started with expression '${cronExpression}' (TZ=${timezone})`,
        );

        const keepAliveCronExpression =
            this.configService.get<string>('GOOGLE_TOKEN_KEEPALIVE_CRON') ?? '0 3 * * *';

        if (this.schedulerRegistry.doesExist('cron', this.keepAliveCronJobName)) {
            this.schedulerRegistry.deleteCronJob(this.keepAliveCronJobName);
        }

        const keepAliveJob = new CronJob(keepAliveCronExpression, () => {
            void this.googleTokenKeepAliveCron();
        }, null, false, timezone);

        this.schedulerRegistry.addCronJob(this.keepAliveCronJobName, keepAliveJob);
        keepAliveJob.start();

        this.logger.log(
            `Cron job '${this.keepAliveCronJobName}' started with expression '${keepAliveCronExpression}' (TZ=${timezone})`,
        );
    }

    getGoogleAuthUrl() {
        return {
            authUrl: this.googleContactsService.getAuthorizationUrl(),
        };
    }

    exchangeGoogleAuthCode(code: string) {
        return this.googleContactsService.exchangeCodeForTokens(code);
    }

    disconnectGoogle() {
        return this.googleContactsService.disconnect();
    }

    async getGoogleStatus() {
        const status = await this.googleContactsService.getTokenStatus();
        const lastLog = await this.prisma.contactSyncLog.findFirst({
            orderBy: { createdAt: 'desc' },
            select: { createdAt: true },
        });

        return {
            ...status,
            lastSyncAt: lastLog?.createdAt ?? null,
        };
    }

    async clearExclusions() {
        const result = await this.prisma.contactSyncExclusion.deleteMany({});
        return { deleted: result.count };
    }

    async updateClientInGoogle(client: {
        id: string;
        firstName: string;
        lastName: string;
        email: string | null;
        phone: string;
        googleContactId: string;
        interestDescription?: string | null;
    }) {
        try {
            await this.googleContactsService.updateContact(client.googleContactId, {
                firstName: client.firstName,
                lastName: client.lastName,
                email: client.email,
                phone: client.phone,
                biography: client.interestDescription ?? null,
            });

            await this.prisma.client.update({
                where: { id: client.id },
                data: { googleSyncedAt: new Date() },
            });

            return { updated: true };
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Update db->google failed for client ${client.id}: ${message}`);
            return { updated: false, reason: message };
        }
    }

    async syncClientToGoogle(client: {
        id: string;
        firstName: string;
        lastName: string;
        email: string | null;
        phone: string;
        interestDescription?: string | null;
        googleContactId?: string | null;
    }) {
        const email = normalizeEmail(client.email);
        const phone = normalizePhone(client.phone);

        if (!email && !phone) {
            return { synced: false, reason: 'Client without email or phone' };
        }

        try {
            const duplicate = await this.googleContactsService.findDuplicateContactByEmailOrPhone(email, phone);

            if (duplicate?.googleContactId) {
                await this.prisma.client.update({
                    where: { id: client.id },
                    data: {
                        googleContactId: duplicate.googleContactId,
                        googleSyncedAt: new Date(),
                    },
                });

                return { synced: false, reason: 'Duplicate in Google detected' };
            }

            const created = await this.googleContactsService.createContact({
                firstName: client.firstName,
                lastName: client.lastName,
                email,
                phone,
                biography: client.interestDescription ?? null,
            });

            await this.prisma.client.update({
                where: { id: client.id },
                data: {
                    googleContactId: created.googleContactId ?? null,
                    googleSyncedAt: new Date(),
                },
            });

            return { synced: true };
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Auto sync db->google failed for client ${client.id}: ${message}`);
            return { synced: false, reason: message };
        }
    }

    async getGooglePreview(forceSync = false, includeExisting = false): Promise<GooglePreviewResponse> {
        const [googleContacts, exclusionIndex, existingIndex] = await Promise.all([
            this.googleContactsService.listAllContacts(),
            this.exclusionService.getExclusionIndex(),
            this.buildExistingClientIndex(),
        ]);

        const candidates: PreviewCandidate[] = [];
        const seenInGoogle = new Set<string>();
        let skippedWithoutIdentifier = 0;
        let skippedWithoutPhone = 0;
        let skippedDuplicates = 0;
        let skippedExcluded = 0;
        const aiEnabled = this.contactAiParser.isEnabled();

        for (const googleContact of googleContacts) {
            const normalizedEmail = normalizeEmail(googleContact.email);
            const phoneInput = googleContact.phone ?? '';
            const { formatted: formattedPhone, isValid: isValidPhone } = formatPhoneNumber(phoneInput);
            const normalizedPhone = isValidPhone ? normalizePhone(formattedPhone) : null;
            // Con IA activa, un teléfono no válido pero con suficientes dígitos se intenta rescatar
            // (solo para contactos nuevos, ver más abajo).
            const canRescuePhone = aiEnabled && !isValidPhone && hasEnoughDigitsForAi(phoneInput);

            if (!normalizedEmail && !normalizedPhone && !canRescuePhone) {
                skippedWithoutIdentifier += 1;
                continue;
            }

            const uniqueKey =
                getContactUniqueKey(normalizedEmail, normalizedPhone) ??
                googleContact.googleContactId ??
                `${googleContact.fullName ?? 'sin-nombre'}-${candidates.length}`;

            const candidateId =
                buildCandidateId({
                    googleContactId: googleContact.googleContactId,
                    email: normalizedEmail,
                    phone: normalizedPhone,
                }) ?? `tmp:${candidates.length}`;

            if (seenInGoogle.has(candidateId)) {
                skippedDuplicates += 1;
                continue;
            }
            seenInGoogle.add(candidateId);

            const existsInDb =
                (googleContact.googleContactId && existingIndex.googleIds.has(googleContact.googleContactId)) ||
                (normalizedEmail && existingIndex.emails.has(normalizedEmail)) ||
                (normalizedPhone && existingIndex.phones.has(normalizedPhone));

            if (existsInDb && !includeExisting) {
                skippedDuplicates += 1;
                continue;
            }

            if (
                !forceSync &&
                this.exclusionService.isExcluded(
                    { googleContactId: googleContact.googleContactId, candidateId },
                    exclusionIndex,
                )
            ) {
                skippedExcluded += 1;
                continue;
            }

            if ((!isValidPhone || !normalizedPhone) && !(canRescuePhone && !existsInDb)) {
                skippedWithoutPhone += 1;
                continue;
            }

            const { firstName, lastName } = normalizeNamePair(
                googleContact.firstName,
                googleContact.lastName,
                googleContact.fullName,
            );
            const fullName = googleContact.fullName?.trim() || `${firstName} ${lastName}`.trim();

            candidates.push({
                candidateId,
                googleContactId: googleContact.googleContactId ?? null,
                firstName,
                lastName,
                fullName,
                email: normalizedEmail,
                phone: isValidPhone ? formattedPhone : phoneInput,
                biography: googleContact.biography ?? null,
                phones: googleContact.phones ?? [],
                emails: googleContact.emails ?? [],
                birthday: googleContact.birthday ?? null,
                address: googleContact.address ?? null,
                organization: googleContact.organization ?? null,
            });
        }

        const lastLog = await this.prisma.contactSyncLog.findFirst({
            where: { direction: 'GOOGLE_TO_DB' },
            orderBy: { createdAt: 'desc' },
            select: { createdAt: true },
        });

        return {
            contacts: candidates,
            summary: {
                totalFromGoogle: googleContacts.length,
                candidates: candidates.length,
                skippedWithoutIdentifier,
                skippedWithoutPhone,
                skippedDuplicates,
                skippedExcluded,
            },
            lastSyncAt: lastLog?.createdAt ?? null,
        };
    }

    async syncGoogleToDb(payload: GoogleToDbSyncDto) {
        const selectedContacts = payload.selectedContacts ?? [];
        const excludedContacts = payload.excludedContacts ?? [];
        const forceSync = payload.forceSync ?? false;

        const exclusionResult = await this.exclusionService.storeExclusions(
            excludedContacts,
            'Excluded by user during manual sync',
        );

        const existingIndex = await this.buildExistingClientIndex();
        const exclusionIndex = forceSync ? null : await this.exclusionService.getExclusionIndex();

        let imported = 0;
        let duplicatesIgnored = 0;
        let excludedIgnored = 0;
        let invalidIgnored = 0;
        let aiProcessed = 0;
        let aiFailed = 0;
        let googleUpdated = 0;
        const aiEnabled = this.contactAiParser.isEnabled();
        const newContacts: PendingNewContact[] = [];

        for (const selectedContact of selectedContacts) {
            const normalizedEmail = normalizeEmail(selectedContact.email);
            const phoneInput = selectedContact.phone ?? '';
            const { formatted: formattedPhone, isValid: isValidPhone } = formatPhoneNumber(phoneInput);
            const normalizedPhone = isValidPhone ? normalizePhone(formattedPhone) : null;
            const googleContactId = selectedContact.googleContactId?.trim() || null;
            const canRescuePhone = aiEnabled && !isValidPhone && hasEnoughDigitsForAi(phoneInput);

            if (!normalizedEmail && !normalizedPhone && !canRescuePhone) {
                invalidIgnored += 1;
                continue;
            }

            if ((!isValidPhone || !normalizedPhone) && !canRescuePhone) {
                invalidIgnored += 1;
                continue;
            }

            if (
                !forceSync &&
                exclusionIndex &&
                this.exclusionService.isExcluded(
                    {
                        googleContactId,
                        candidateId: selectedContact.candidateId,
                    },
                    exclusionIndex,
                )
            ) {
                excludedIgnored += 1;
                continue;
            }

            const existsInDb =
                (googleContactId && existingIndex.googleIds.has(googleContactId)) ||
                (normalizedEmail && existingIndex.emails.has(normalizedEmail)) ||
                (normalizedPhone && existingIndex.phones.has(normalizedPhone));

            if (existsInDb) {
                // Contactos ya sincronizados: sin IA; se requiere teléfono válido como antes.
                if (!isValidPhone) {
                    invalidIgnored += 1;
                    continue;
                }

                const clientSelect = { id: true, googleContactId: true } as const;

                // Primero el cliente ya vinculado a este contacto de Google: si se busca con un OR,
                // puede salir otro cliente con el mismo teléfono/email y chocar con el @unique de google_contact_id.
                let existingClient = googleContactId
                    ? await this.prisma.client.findUnique({ where: { googleContactId }, select: clientSelect })
                    : null;

                if (!existingClient) {
                    const fallbackWhere = [
                        normalizedEmail ? { email: normalizedEmail } : undefined,
                        formattedPhone ? { phone: formattedPhone } : undefined,
                        normalizedPhone ? { phone: normalizedPhone } : undefined,
                    ].filter(Boolean) as Array<{ email?: string | null; phone?: string }>;

                    const fallbackClient = fallbackWhere.length
                        ? await this.prisma.client.findFirst({ where: { OR: fallbackWhere }, select: clientSelect })
                        : null;

                    // Si ese cliente ya está vinculado a OTRO contacto de Google, no se pisa con datos ajenos.
                    const linkedToAnotherContact =
                        googleContactId &&
                        fallbackClient?.googleContactId &&
                        fallbackClient.googleContactId !== googleContactId;
                    existingClient = linkedToAnotherContact ? null : fallbackClient;
                }

                const { firstName, lastName } = normalizeNamePair(
                    selectedContact.firstName,
                    selectedContact.lastName,
                    selectedContact.fullName,
                );
                const incomingBiography = selectedContact.biography?.trim() || null;
                if (existingClient) {
                    try {
                        await this.prisma.client.update({
                            where: { id: existingClient.id },
                            data: {
                                firstName,
                                lastName,
                                email: normalizedEmail,
                                phone: formattedPhone,
                                googleContactId: googleContactId ?? existingClient.googleContactId,
                                interestDescription: incomingBiography,
                                googleSyncedAt: new Date(),
                            },
                        });
                    } catch (error) {
                        // Un contacto con conflicto no debe tumbar toda la sincronización.
                        const message = error instanceof Error ? error.message : 'Unknown error';
                        this.logger.warn(
                            `No se pudo actualizar el cliente ${existingClient.id} desde Google (${googleContactId ?? 'sin id'}): ${message}`,
                        );
                    }
                }

                duplicatesIgnored += 1;
                continue;
            }

            newContacts.push({
                selectedContact,
                googleContactId,
                normalizedEmail,
                formattedPhone: isValidPhone ? formattedPhone : null,
            });
        }

        // Solo los contactos nuevos (no presentes en la BD) pasan por la IA.
        const aiResults = await this.contactAiParser.parseMany(
            newContacts.map(({ selectedContact }) => this.toRawContactInput(selectedContact)),
        );

        for (const [index, pending] of newContacts.entries()) {
            const { googleContactId } = pending;
            const ai = aiResults[index];
            if (aiEnabled) {
                if (ai) aiProcessed += 1;
                else aiFailed += 1;
            }

            const data = ai
                ? this.buildClientDataFromAi(ai, pending)
                : this.buildClientDataFallback(pending);

            if (!data.phone) {
                invalidIgnored += 1;
                continue;
            }

            // Re-chequeo de duplicados con los datos ya normalizados (también evita duplicados dentro del lote).
            const normalizedPhone = normalizePhone(data.phone);
            if (
                (googleContactId && existingIndex.googleIds.has(googleContactId)) ||
                (data.email && existingIndex.emails.has(data.email)) ||
                (normalizedPhone && existingIndex.phones.has(normalizedPhone))
            ) {
                duplicatesIgnored += 1;
                continue;
            }

            await this.prisma.client.create({
                data: {
                    ...data,
                    phone: data.phone,
                    birthDate: data.birthDate ? new Date(data.birthDate) : null,
                    googleContactId,
                    googleSyncedAt: new Date(),
                },
            });

            imported += 1;

            if (googleContactId) existingIndex.googleIds.add(googleContactId);
            if (data.email) existingIndex.emails.add(data.email);
            if (normalizedPhone) existingIndex.phones.add(normalizedPhone);

            // Reescribir el contacto en Google con los datos formateados por la IA.
            if (ai && googleContactId) {
                try {
                    await this.googleContactsService.updateContact(googleContactId, {
                        firstName: data.firstName,
                        lastName: data.lastName,
                        email: data.email,
                        phone: data.phone,
                        biography: data.interestDescription,
                        birthday: data.birthDate ?? undefined,
                        address: data.address ?? undefined,
                    });
                    googleUpdated += 1;
                } catch (error) {
                    const message = error instanceof Error ? error.message : 'Unknown error';
                    this.logger.error(`No se pudo actualizar en Google el contacto ${googleContactId}: ${message}`);
                }
            }
        }

        await this.prisma.contactSyncLog.create({
            data: {
                direction: 'GOOGLE_TO_DB',
                importedCount: imported,
                duplicateCount: duplicatesIgnored,
                excludedCount: excludedIgnored + exclusionResult.stored,
                invalidCount: invalidIgnored,
                details: {
                    selectedCount: selectedContacts.length,
                    excludedCount: excludedContacts.length,
                    forceSync,
                    aiProcessed,
                    aiFailed,
                    googleUpdated,
                },
            },
        });

        return {
            imported,
            duplicatesIgnored,
            excludedIgnored,
            invalidIgnored,
            exclusionsStored: exclusionResult.stored,
            aiProcessed,
            aiFailed,
            googleUpdated,
        };
    }

    private toRawContactInput(contact: GoogleContactSelectionDto): RawContactInput {
        const unique = (values: Array<string | undefined>) =>
            values.filter((value, index, all): value is string => Boolean(value) && all.indexOf(value) === index);

        return {
            givenName: contact.firstName ?? null,
            familyName: contact.lastName ?? null,
            displayName: contact.fullName ?? null,
            phones: unique([contact.phone, ...(contact.phones ?? [])]),
            emails: unique([contact.email, ...(contact.emails ?? [])]),
            birthday: contact.birthday ?? null,
            address: contact.address ?? null,
            organization: contact.organization ?? null,
            biography: contact.biography ?? null,
        };
    }

    private buildClientDataFromAi(ai: ParsedContact, pending: PendingNewContact) {
        return {
            firstName: ai.firstName,
            lastName: ai.lastName,
            email: ai.email ?? pending.normalizedEmail,
            phone: ai.phone ?? pending.formattedPhone,
            birthDate: ai.birthDate,
            address: ai.address,
            notes: ai.notes,
            interestDescription: ai.interestDescription,
        };
    }

    private buildClientDataFallback(pending: PendingNewContact) {
        const { selectedContact } = pending;
        const { firstName, lastName } = normalizeNamePair(
            selectedContact.firstName,
            selectedContact.lastName,
            selectedContact.fullName,
        );

        return {
            firstName,
            lastName,
            email: pending.normalizedEmail,
            phone: pending.formattedPhone,
            birthDate: null as string | null,
            address: null as string | null,
            notes: null as string | null,
            interestDescription: selectedContact.biography?.trim() || null,
        };
    }

    async syncDbToGoogle() {
        const clients = await this.prisma.client.findMany({
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                interestDescription: true,
                googleContactId: true,
            },
        });

        let synced = 0;
        let duplicatesIgnored = 0;
        let invalidIgnored = 0;

        for (const client of clients) {
            const email = normalizeEmail(client.email);
            const phone = normalizePhone(client.phone);

            if (!email && !phone) {
                invalidIgnored += 1;
                continue;
            }

            if (client.googleContactId) {
                duplicatesIgnored += 1;
                continue;
            }

            const result = await this.syncClientToGoogle(client);
            if (result.synced) {
                synced += 1;
            } else {
                duplicatesIgnored += 1;
            }
        }

        await this.prisma.contactSyncLog.create({
            data: {
                direction: 'DB_TO_GOOGLE',
                importedCount: synced,
                duplicateCount: duplicatesIgnored,
                invalidCount: invalidIgnored,
            },
        });

        return { synced, duplicatesIgnored, invalidIgnored };
    }

    async syncGoogleToDbCron() {
        this.logger.log('Starting scheduled Google Contacts -> DB sync');

        try {
            const preview = await this.getGooglePreview(false, true);
            const selectedContacts: GoogleContactSelectionDto[] = preview.contacts.map((contact) => ({
                candidateId: contact.candidateId,
                googleContactId: contact.googleContactId ?? undefined,
                firstName: contact.firstName,
                lastName: contact.lastName,
                fullName: contact.fullName,
                email: contact.email ?? undefined,
                phone: contact.phone ?? undefined,
                biography: contact.biography ?? undefined,
                phones: contact.phones,
                emails: contact.emails,
                birthday: contact.birthday ?? undefined,
                address: contact.address ?? undefined,
                organization: contact.organization ?? undefined,
            }));
            const result = await this.syncGoogleToDb({
                selectedContacts,
                excludedContacts: [],
            });

            this.logger.log(
                `Scheduled sync completed. Imported=${result.imported}, duplicates=${result.duplicatesIgnored}, excluded=${result.excludedIgnored}`,
            );
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Scheduled sync failed: ${message}`);
        }

        // Clientes guardados en la plataforma que no llegaron a Google (Google no respondió al crearlos).
        await this.retryPendingClientsToGoogle();
    }

    /**
     * Sube a Google Contacts los clientes que quedaron sin googleContactId. El cliente siempre se guarda primero
     * en la base de datos (syncClientToGoogle no lanza); aquí se reintenta. Si Google sigue sin responder, se
     * corta el lote y se prueba en el próximo ciclo.
     */
    async retryPendingClientsToGoogle(batch = 25): Promise<{ synced: number; pending: number }> {
        const pending = await this.prisma.client.findMany({
            where: { googleContactId: null },
            orderBy: { createdAt: 'asc' },
            take: batch,
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                interestDescription: true,
                googleContactId: true,
            },
        });
        let synced = 0;
        let attempted = 0;
        for (const client of pending) {
            if (!normalizeEmail(client.email) && !normalizePhone(client.phone)) continue;
            attempted += 1;
            const result = await this.syncClientToGoogle(client);
            if (result.synced || result.reason === 'Duplicate in Google detected') {
                synced += 1;
                continue;
            }
            break;
        }
        if (attempted) {
            this.logger.log(`Pending clients -> Google: ${synced}/${attempted} synced`);
        }
        return { synced, pending: pending.length };
    }

    async googleTokenKeepAliveCron() {
        try {
            const { expiresAt } = await this.googleContactsService.ensureFreshToken();
            this.logger.log(`Google token keep-alive OK. expiresAt=${expiresAt ?? 'unknown'}`);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Google token keep-alive failed: ${message}`);
        }
    }

    private async buildExistingClientIndex(): Promise<ExistingClientIndex> {
        const clients = await this.prisma.client.findMany({
            select: {
                email: true,
                phone: true,
                googleContactId: true,
            },
        });

        const emails = new Set<string>();
        const phones = new Set<string>();
        const googleIds = new Set<string>();

        clients.forEach((client) => {
            const normalizedEmail = normalizeEmail(client.email);
            const normalizedPhone = normalizePhone(client.phone);

            if (normalizedEmail) emails.add(normalizedEmail);
            if (normalizedPhone) phones.add(normalizedPhone);
            if (client.googleContactId) googleIds.add(client.googleContactId);
        });

        return { emails, phones, googleIds };
    }
}
