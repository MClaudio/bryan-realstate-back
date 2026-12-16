"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALERT_BUTTONS = exports.renderAlertPreview = exports.toTemplateVariable = exports.factsHash = exports.buildAlertFacts = exports.MAX_ALERT_CHARS = void 0;
exports.fallbackAlertText = fallbackAlertText;
exports.validateAlertText = validateAlertText;
const crypto_1 = require("crypto");
const reply_validator_1 = require("../agent/reply-validator");
exports.MAX_ALERT_CHARS = 450;
const TYPE = {
    Casa: 'Casa',
    Terreno: 'Terreno',
    Casa_y_terreno: 'Casa con terreno',
    Departamento: 'Departamento',
    Finca: 'Finca',
    Lote: 'Lote',
};
const buildAlertFacts = (p) => ({
    codigo: p.code,
    tipo: TYPE[p.propertyType],
    canton: p.city?.name ?? null,
    sector: p.referenceSector ?? null,
    area_terreno_m2: Number(p.landArea) || null,
    area_construccion_m2: Number(p.constructionArea) || null,
    precio_usd: Number(p.price) || null,
    servicios: p.hasBasicServices && Array.isArray(p.basicServices) ? p.basicServices.map(String) : [],
    descripcion: p.publicShortDescription ?? null,
});
exports.buildAlertFacts = buildAlertFacts;
const factsHash = (f) => (0, crypto_1.createHash)('sha256').update(JSON.stringify(f)).digest('hex');
exports.factsHash = factsHash;
const usd = (n) => `USD ${Math.round(n).toLocaleString('es-EC')}`;
const m2 = (n) => `${Math.round(n).toLocaleString('es-EC')} m²`;
function fallbackAlertText(f) {
    const where = [f.sector, f.canton].filter(Boolean).join(', ');
    const area = f.area_terreno_m2 ? m2(f.area_terreno_m2) : f.area_construccion_m2 ? m2(f.area_construccion_m2) : null;
    const parts = [
        `Acaba de entrar una propiedad que encaja con lo que buscas: ${f.tipo.toLowerCase()}${where ? ` en ${where}` : ''}`,
        area,
        f.precio_usd ? `a ${usd(f.precio_usd)}` : null,
    ].filter(Boolean);
    const services = f.servicios.length ? ` Cuenta con ${f.servicios.join(', ')}.` : '';
    return `${parts.join(', ')}.${services} ¿Te gustaría conocerla?`;
}
const toTemplateVariable = (text) => text.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, exports.MAX_ALERT_CHARS);
exports.toTemplateVariable = toTemplateVariable;
function validateAlertText(text, facts) {
    const single = (0, exports.toTemplateVariable)(text);
    if (single.length < 20)
        return { ok: false, text: single, violations: ['muy_corto'] };
    const result = (0, reply_validator_1.validateReply)({ reply: single, facts: [facts], allowedHosts: [], maxEmojisPerMessage: 1 });
    if (result.status === 'BLOCKED')
        return { ok: false, text: single, violations: result.violations };
    return { ok: true, text: (0, exports.toTemplateVariable)(result.messages.join(' ')), violations: result.violations };
}
const renderAlertPreview = (firstName, content) => `Hola ${firstName?.trim() || ''} 👋\n\n${content}\n\nResponde a este mensaje si quieres más información.`.replace('Hola  👋', 'Hola 👋');
exports.renderAlertPreview = renderAlertPreview;
exports.ALERT_BUTTONS = ['Quiero más info', 'No me interesa', 'No deseo recibir avisos'];
//# sourceMappingURL=alert-message.js.map