import { Injectable } from '@nestjs/common';
import { UserType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { phoneTail } from './utils/phone';

const CACHE_MS = 60_000;

/**
 * Comparaciones por teléfono **normalizado** (corrige N7: la lista negra y los usuarios ADMIN
 * se comparaban con el número crudo y un formato distinto los evadía).
 */
@Injectable()
export class ContactGuardService {
  private blacklist: { at: number; tails: Set<string> } | null = null;
  private admins: { at: number; tails: Set<string> } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async isBlacklisted(phone: string | null | undefined): Promise<boolean> {
    const tail = phoneTail(phone);
    if (tail.length < 9) return false;
    if (!this.blacklist || Date.now() - this.blacklist.at > CACHE_MS) {
      const rows = await this.prisma.blacklist.findMany({ select: { phone: true } });
      this.blacklist = {
        at: Date.now(),
        tails: new Set(rows.map((r) => phoneTail(r.phone)).filter((t) => t.length >= 9)),
      };
    }
    return this.blacklist.tails.has(tail);
  }

  /** Usuario ADMIN activo con ese teléfono (para enrutar a Polo solo en la línea ADMIN). */
  async isActiveAdmin(phone: string | null | undefined): Promise<boolean> {
    const tail = phoneTail(phone);
    if (tail.length < 9) return false;
    if (!this.admins || Date.now() - this.admins.at > CACHE_MS) {
      const rows = await this.prisma.user.findMany({
        where: { type: UserType.ADMIN, isActive: true, phone: { not: null } },
        select: { phone: true },
      });
      this.admins = {
        at: Date.now(),
        tails: new Set(rows.map((r) => phoneTail(r.phone)).filter((t) => t.length >= 9)),
      };
    }
    return this.admins.tails.has(tail);
  }

  invalidate(): void {
    this.blacklist = null;
    this.admins = null;
  }
}
