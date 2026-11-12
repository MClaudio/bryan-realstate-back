"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.POOR_QUALITY = void 0;
exports.whatsappQualityIsPoor = whatsappQualityIsPoor;
exports.POOR_QUALITY = ['RED', 'YELLOW', 'LOW', 'MEDIUM', 'FLAGGED'];
async function whatsappQualityIsPoor(prisma) {
    const st = await prisma.integrationStatus.findUnique({ where: { source: 'META' } });
    const q = String(st?.meta?.whatsappQuality ?? '').toUpperCase();
    return exports.POOR_QUALITY.includes(q);
}
//# sourceMappingURL=wa-quality.js.map