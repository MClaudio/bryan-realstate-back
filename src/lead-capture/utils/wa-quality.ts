import type { PrismaService } from '../../prisma/prisma.service';

/** Calificaciones de Meta que pausan los envíos de marketing (avisos y seguimientos). */
export const POOR_QUALITY = ['RED', 'YELLOW', 'LOW', 'MEDIUM', 'FLAGGED'];

/**
 * Calidad del número de la empresa. Fuente principal: la revisión del backend (Configuración → Conexiones,
 * fuente WHATSAPP). Respaldo: el heartbeat antiguo de n8n (fuente META). Sin dato = no se pausa.
 */
export async function whatsappQualityIsPoor(prisma: PrismaService): Promise<boolean> {
  const rows = await prisma.integrationStatus.findMany({ where: { source: { in: ['WHATSAPP', 'META'] } } });
  const quality = (source: string) =>
    String((rows.find((r) => r.source === source)?.meta as Record<string, unknown> | null)?.whatsappQuality ?? '').toUpperCase();
  const q = quality('WHATSAPP') || quality('META');
  return POOR_QUALITY.includes(q);
}
