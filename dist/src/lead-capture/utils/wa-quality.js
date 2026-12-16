"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.POOR_QUALITY = void 0;
exports.whatsappQualityIsPoor = whatsappQualityIsPoor;
exports.POOR_QUALITY = ['RED', 'YELLOW', 'LOW', 'MEDIUM', 'FLAGGED'];
async function whatsappQualityIsPoor(prisma) {
    const rows = await prisma.integrationStatus.findMany({ where: { source: { in: ['WHATSAPP', 'META'] } } });
    const quality = (source) => String(rows.find((r) => r.source === source)?.meta?.whatsappQuality ?? '').toUpperCase();
    const q = quality('WHATSAPP') || quality('META');
    return exports.POOR_QUALITY.includes(q);
}
//# sourceMappingURL=wa-quality.js.map