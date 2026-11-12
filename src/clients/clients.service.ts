import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { NormalizeClientDto } from './dto/normalize-client.dto';
import { ContactAiParserService } from '../ai/contact-ai-parser.service';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';
import { SyncContactsService } from '../sync-contacts/sync-contacts.service';
import {
  formatPhoneNumber,
  validatePhoneNumber,
} from '../utils/phoneFormatter';
import { normalizeNamePair } from '../sync-contacts/utils/contact-normalization';
import { RecommendationsQueueService } from '../recommendations/recommendations-queue.service';
import { phoneTail } from '../lead-capture/utils/phone';

@Injectable()
export class ClientsService {
  constructor(
    private prisma: PrismaService,
    private syncContactsService: SyncContactsService,
    private contactAiParser: ContactAiParserService,
    private recommendationsQueue: RecommendationsQueueService,
  ) {}

  /** Devuelve una sugerencia normalizada con IA de los datos del formulario. No guarda nada. */
  async normalize(dto: NormalizeClientDto) {
    const { contact, error } = await this.contactAiParser.parseContactDetailed({
      givenName: dto.firstName ?? null,
      familyName: dto.lastName ?? null,
      phones: dto.phone ? [dto.phone] : [],
      emails: dto.email ? [dto.email] : [],
      birthday: dto.birthDate ?? null,
      address: dto.address ?? null,
      notes: dto.notes ?? null,
      interestDescription: dto.interestDescription ?? null,
    });

    if (!contact) {
      throw new ServiceUnavailableException(
        error ?? 'No se pudo normalizar con IA. Intenta nuevamente.',
      );
    }

    return contact;
  }

  /**
   * El teléfono identifica al cliente: no puede repetirse. Compara por los últimos 9 dígitos
   * (igual que leads y Google Contacts) para no aceptar el mismo número en formatos distintos.
   * Los clientes creados antes de esta regla no se tocan.
   */
  private async assertPhoneAvailable(formattedPhone: string, excludeId?: string) {
    const existing = await this.prisma.client.findFirst({
      where: {
        phone: { endsWith: phoneTail(formattedPhone) },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true, firstName: true, lastName: true },
    });

    if (existing) {
      throw new ConflictException({
        code: 'PHONE_EXISTS',
        message: `Ya existe un cliente con el teléfono ${formattedPhone}`,
        clientId: existing.id,
      });
    }
  }

  async create(createClientDto: CreateClientDto) {
    if (createClientDto.email) {
      const existingClient = await this.prisma.client.findFirst({
        where: { email: createClientDto.email },
      });
      if (existingClient) {
        throw new ConflictException(
          `Client with email ${createClientDto.email} already exists`,
        );
      }
    }

    // Validar y formatear teléfono
    if (!createClientDto.phone || !createClientDto.phone.trim()) {
      throw new BadRequestException('El teléfono es requerido');
    }

    if (!validatePhoneNumber(createClientDto.phone)) {
      throw new BadRequestException(
        'El número telefónico es inválido. Debe incluir código de país y tener al menos 7 dígitos (ej: +593978961341 o 0978961341)',
      );
    }

    const { formatted: formattedPhone } = formatPhoneNumber(
      createClientDto.phone,
    );

    await this.assertPhoneAvailable(formattedPhone);

    const { password, ...clientData } = createClientDto;
    let passwordHash = undefined;

    if (password) {
      const salt = await bcrypt.genSalt();
      passwordHash = await bcrypt.hash(password, salt);
    }

    const { firstName, lastName } = normalizeNamePair(
      clientData.firstName,
      clientData.lastName,
    );

    const createdClient = await this.prisma.client.create({
      data: {
        ...clientData,
        firstName,
        lastName,
        phone: formattedPhone,
        password: passwordHash,
      },
    });

    await this.syncContactsService.syncClientToGoogle(createdClient);

    // Lee qué busca (reglas; IA solo si es ambiguo) y le busca propiedades en segundo plano.
    if (
      createdClient.interestDescription?.trim() ||
      createdClient.notes?.trim()
    ) {
      await this.recommendationsQueue.enqueueClient(createdClient.id);
    }

    return createdClient;
  }

  /**
   * Sin `page`/`limit` devuelve el arreglo completo (selectores y otros módulos).
   * Con `page` o `limit` devuelve `{ data, total, page, limit, totalPages }`.
   */
  async findAll(query: { page?: string; limit?: string; search?: string } = {}) {
    const include = {
      user: {
        select: { id: true, firstName: true, lastName: true },
      },
    };
    const orderBy = { createdAt: 'desc' as const };

    const paginated = query.page !== undefined || query.limit !== undefined;
    const term = query.search?.trim();
    // Cada palabra debe coincidir con nombre, apellido, email o teléfono.
    const where: Prisma.ClientWhereInput | undefined = term
      ? {
          AND: term.split(/\s+/).map((part) => ({
            OR: [
              { firstName: { contains: part, mode: 'insensitive' as const } },
              { lastName: { contains: part, mode: 'insensitive' as const } },
              { email: { contains: part, mode: 'insensitive' as const } },
              { phone: { contains: part } },
            ],
          })),
        }
      : undefined;

    if (!paginated) {
      return this.prisma.client.findMany({
        where,
        orderBy,
        omit: { password: true },
        include,
      });
    }

    const limit = Math.min(
      Math.max(parseInt(query.limit ?? '', 10) || 10, 1),
      1000,
    );
    const requestedPage = Math.max(parseInt(query.page ?? '', 10) || 1, 1);

    const total = await this.prisma.client.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(requestedPage, totalPages);

    const data = await this.prisma.client.findMany({
      where,
      orderBy,
      omit: { password: true },
      include,
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit, totalPages };
  }

  async findOne(id: string) {
    const client = await this.prisma.client.findUnique({
      where: { id },
      // Nunca devolver el hash de la contraseña en la API.
      omit: { password: true },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found`);
    }

    return client;
  }

  async update(id: string, updateClientDto: UpdateClientDto) {
    const client = await this.prisma.client.findUnique({ where: { id } });
    if (!client) throw new NotFoundException(`Client with ID ${id} not found`);

    const { password, ...updateData } = updateClientDto;
    const data: any = { ...updateData };

    if (
      updateData.firstName !== undefined ||
      updateData.lastName !== undefined
    ) {
      const merged = normalizeNamePair(
        updateData.firstName !== undefined
          ? updateData.firstName
          : client.firstName,
        updateData.lastName !== undefined
          ? updateData.lastName
          : client.lastName,
      );
      data.firstName = merged.firstName;
      data.lastName = merged.lastName;
    }

    // Validar y formatear teléfono si se proporciona
    if (updateData.phone) {
      if (!updateData.phone.trim()) {
        throw new BadRequestException('El teléfono no puede estar vacío');
      }

      if (!validatePhoneNumber(updateData.phone)) {
        throw new BadRequestException(
          'El número telefónico es inválido. Debe incluir código de país y tener al menos 7 dígitos (ej: +593978961341 o 0978961341)',
        );
      }

      const { formatted: formattedPhone } = formatPhoneNumber(updateData.phone);
      if (formattedPhone !== client.phone) {
        await this.assertPhoneAvailable(formattedPhone, id);
      }
      data.phone = formattedPhone;
    }

    if (password) {
      const salt = await bcrypt.genSalt();
      data.password = await bcrypt.hash(password, salt);
    }

    // Preferencia de avisos marcada a mano por el asesor (queda la fecha y el origen).
    if (updateData.alertsPreference !== undefined && updateData.alertsPreference !== client.alertsPreference) {
      data.alertsPreferenceAt = new Date();
      data.alertsPreferenceSource = 'asesor';
      data.alertsPreferenceEvidence = Prisma.DbNull;
    }

    const updatedClient = await this.prisma.client.update({
      where: { id },
      data,
    });

    // Cambió lo que busca: se vuelven a leer sus criterios y a buscarle propiedades.
    if (
      (client.interestDescription ?? '') !==
        (updatedClient.interestDescription ?? '') ||
      (client.notes ?? '') !== (updatedClient.notes ?? '')
    ) {
      await this.recommendationsQueue.enqueueClient(id);
    }

    if (updatedClient.googleContactId) {
      await this.syncContactsService.updateClientInGoogle({
        id: updatedClient.id,
        firstName: updatedClient.firstName,
        lastName: updatedClient.lastName,
        email: updatedClient.email,
        phone: updatedClient.phone,
        googleContactId: updatedClient.googleContactId,
        interestDescription: updatedClient.interestDescription,
      });
    } else {
      await this.syncContactsService.syncClientToGoogle(updatedClient);
    }

    return updatedClient;
  }

  async remove(id: string) {
    const client = await this.prisma.client.findUnique({ where: { id } });
    if (!client) throw new NotFoundException(`Client with ID ${id} not found`);

    return this.prisma.client.delete({
      where: { id },
    });
  }
}
