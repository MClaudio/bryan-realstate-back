import { Injectable, ConflictException, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { ChangePasswordDto } from './dto/change-password.dto';

const AUTH_CACHE_TTL_MS = 15_000;

export interface AuthState {
  id: string;
  username: string;
  type: string;
  isActive: boolean;
  tokenVersion: number;
}

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  /** Estado mínimo para validar cada petición autenticada; caché corta para no ir a la base cada vez. */
  private readonly authCache = new Map<string, { state: AuthState | null; expiresAt: number }>();

  async getAuthState(userId: string): Promise<AuthState | null> {
    const now = Date.now();
    const hit = this.authCache.get(userId);
    if (hit && hit.expiresAt > now) return hit.state;
    const state = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, type: true, isActive: true, tokenVersion: true },
    });
    if (this.authCache.size > 5000) this.authCache.clear();
    this.authCache.set(userId, { state, expiresAt: now + AUTH_CACHE_TTL_MS });
    return state;
  }

  invalidateAuthState(userId: string) {
    this.authCache.delete(userId);
  }

  /** Fija una contraseña nueva e invalida todas las sesiones anteriores del usuario. */
  async setPassword(id: string, newPassword: string, extra: Record<string, unknown> = {}) {
    const hash = await bcrypt.hash(newPassword, 10);
    const updated = await this.prisma.user.update({
      where: { id },
      data: { password: hash, tokenVersion: { increment: 1 }, ...extra },
      select: { id: true, username: true, type: true, tokenVersion: true, hasChangedDefaultPassword: true, updatedAt: true },
    });
    this.invalidateAuthState(id);
    return updated;
  }

  async create(createUserDto: CreateUserDto) {
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: createUserDto.username },
          { email: createUserDto.email },
          { ruc: createUserDto.ruc },
        ],
      },
    });

    if (existingUser) {
      throw new ConflictException('Usuario, email o RUC ya existen');
    }

    const salt = await bcrypt.genSalt();
    const passwordHash = await bcrypt.hash(createUserDto.password, salt);

    const { password, ...userData } = createUserDto;

    // El perfil es obligatorio: nunca se asigna ADMIN por omisión.
    if (!userData.profileId) throw new BadRequestException('Selecciona un perfil para el usuario');
    await this.assertProfileUsable(userData.profileId);

    const created = await this.prisma.user.create({
      data: {
        ...userData,
        password: passwordHash,
      },
    });
    const { password: _hash, resetPasswordToken, resetPasswordExpires, tokenVersion, ...safe } = created;
    return safe;
  }

  private async assertProfileUsable(profileId: string) {
    const profile = await this.prisma.profile.findUnique({ where: { id: profileId } });
    if (!profile || !profile.isActive) {
      throw new BadRequestException('El perfil seleccionado no existe o está inactivo');
    }
  }

  async findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        firstName: true,
        lastName: true,
        username: true,
        email: true,
        phone: true,
        address: true,
        ruc: true,
        type: true,
        profileId: true,
        profile: { select: { id: true, name: true } },
        isActive: true,
        hasChangedDefaultPassword: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /** Usuarios activos con solo id y nombre; sirve para seleccionar asesor sin exponer datos de Usuarios. */
  async findAdvisors() {
    const users = await this.prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, firstName: true, lastName: true, phone: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
    // hasWhatsapp: si recibirá los avisos de citas por WhatsApp (sin exponer el número).
    return users.map(({ phone, ...u }) => ({ ...u, hasWhatsapp: !!phone?.replace(/\D/g, '') }));
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    const { password, resetPasswordToken, resetPasswordExpires, tokenVersion, ...result } = user;
    return result;
  }

  async findByUsername(username: string) {
    return this.prisma.user.findUnique({
      where: { username },
    });
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException(`User with ID ${id} not found`);

    if (updateUserDto.profileId) await this.assertProfileUsable(updateUserDto.profileId);

    // Al desactivar se invalidan sus sesiones.
    const deactivating = updateUserDto.isActive === false && user.isActive;
    const updated = await this.prisma.user.update({
      where: { id },
      data: { ...updateUserDto, ...(deactivating ? { tokenVersion: { increment: 1 } } : {}) },
    });
    this.invalidateAuthState(id);
    const { password: _hash, resetPasswordToken, resetPasswordExpires, tokenVersion, ...safe } = updated;
    return safe;
  }

  async remove(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException(`User with ID ${id} not found`);

    const result = await this.prisma.user.update({
      where: { id },
      data: { isActive: false, tokenVersion: { increment: 1 } },
      select: { id: true, isActive: true },
    });
    this.invalidateAuthState(id);
    return result;
  }

  /**
   * Cambia la contraseña. Cada quien la suya (con la actual); la de otro usuario solo con permiso
   * de edición sobre Usuarios. Devuelve el usuario con su nueva versión de sesión.
   */
  async changePassword(
    id: string,
    dto: ChangePasswordDto,
    requester: { userId: string },
    canEditUsers: boolean,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException(`User with ID ${id} not found`);

    const isSelf = requester?.userId === id;
    if (!isSelf && !canEditUsers) {
      throw new ForbiddenException('No tienes permiso para cambiar esta contraseña');
    }

    if (!canEditUsers) {
      if (!dto.currentPassword) {
        throw new ConflictException('La contraseña actual es requerida');
      }
      const match = await bcrypt.compare(dto.currentPassword, user.password);
      if (!match) {
        throw new ConflictException('La contraseña actual es incorrecta');
      }
    }

    return this.setPassword(id, dto.newPassword, { hasChangedDefaultPassword: true });
  }
}
