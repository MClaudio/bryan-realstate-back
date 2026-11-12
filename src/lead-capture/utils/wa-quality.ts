import type { PrismaService } from '../../prisma/prisma.service';

/** Calificaciones de Meta que pausan los envíos de marketing (avisos y seguimientos). */
export const POOR_QUALITY = ['RED', 'YELLOW', 'LOW', 'MEDIUM', 'FLAGGED'];

/** Calidad del número de la empresa según el último heartbeat de Meta (n8n). Sin dato = no se pausa. */
export async function whatsappQualityIsPoor(prisma: PrismaService): Promise<boolean> {
  const st = await prisma.integrationStatus.findUnique({ where: { source: 'META' } });
  const q = String((st?.meta as Record<string, unknown> | null)?.whatsappQuality ?? '').toUpperCase();
  return POOR_QUALITY.includes(q);
}
