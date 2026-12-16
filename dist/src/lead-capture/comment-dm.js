"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_TIKTOK_REPLIES = exports.TIKTOK_VARIABLES = exports.pickVariant = exports.whatsappLink = exports.DEFAULT_PUBLIC_REPLIES = exports.DEFAULT_DM_TEMPLATE = exports.DM_VARIABLES = void 0;
exports.validateDmTemplate = validateDmTemplate;
exports.renderDm = renderDm;
exports.renderAmbiguousDm = renderAmbiguousDm;
exports.validateTiktokReply = validateTiktokReply;
exports.renderTiktokReply = renderTiktokReply;
exports.DM_VARIABLES = [
    'nombre',
    'tipo',
    'sector',
    'canton',
    'area',
    'precio',
    'servicios',
    'link_whatsapp',
];
exports.DEFAULT_DM_TEMPLATE = '¡Hola, {nombre}! Gracias por escribir en la publicación. Te cuento: {tipo} en {canton}, {area}, a {precio}. {servicios}' +
    'Si quieres más detalles o coordinar una visita, escríbeme por aquí o a nuestro WhatsApp: {link_whatsapp}';
exports.DEFAULT_PUBLIC_REPLIES = [
    '¡Gracias por tu interés! Te escribimos por mensaje privado.',
    '¡Hola! Revisa tu bandeja, te enviamos la información.',
    'Te acabamos de enviar los detalles por interno.',
];
const TYPE_LABEL = {
    Casa: 'casa',
    Terreno: 'terreno',
    Casa_y_terreno: 'casa con terreno',
    Departamento: 'departamento',
    Finca: 'finca',
    Lote: 'lote',
};
const URL_LIKE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|ec|net|org|app|ly|gl|me)\b)/i;
function validateDmTemplate(template) {
    if (!template)
        return null;
    const withoutVars = template.replace(/\{[a-z_]+\}/g, '');
    if (URL_LIKE.test(withoutVars)) {
        return 'La plantilla no puede tener enlaces, fotos ni ubicación. Para WhatsApp usa la variable {link_whatsapp}.';
    }
    const unknown = [...template.matchAll(/\{([a-z_]+)\}/g)]
        .map((m) => m[1])
        .filter((v) => !exports.DM_VARIABLES.includes(v));
    if (unknown.length)
        return `Variables no permitidas: ${[...new Set(unknown)].map((v) => `{${v}}`).join(', ')}`;
    return null;
}
const usd = (n) => `USD ${Math.round(n).toLocaleString('es-EC')}`;
const m2 = (n) => `${Math.round(n).toLocaleString('es-EC')} m²`;
const whatsappLink = (companyNumber, code, ref) => {
    const digits = String(companyNumber ?? '').replace(/\D/g, '');
    if (!digits)
        return null;
    const text = code ? `Hola, me interesa la propiedad de su publicación (ref ${ref})` : `Hola, vi su publicación (ref ${ref})`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};
exports.whatsappLink = whatsappLink;
const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0]?.replace(/[^\p{L}'-]/gu, '') || '';
const joinList = (items) => items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
function renderDm(template, input) {
    const p = input.property;
    const area = p.landArea ? m2(p.landArea) : p.constructionArea ? m2(p.constructionArea) : '';
    const services = p.basicServices.filter(Boolean);
    const vars = {
        nombre: firstName(input.authorName),
        tipo: TYPE_LABEL[p.propertyType],
        sector: p.referenceSector ?? '',
        canton: p.cityName ?? p.referenceSector ?? '',
        area,
        precio: p.price ? usd(p.price) : '',
        servicios: services.length ? `Cuenta con ${joinList(services)}. ` : '',
        link_whatsapp: input.link ?? '',
    };
    let text = (template || exports.DEFAULT_DM_TEMPLATE).replace(/\{([a-z_]+)\}/g, (_, k) => vars[k] ?? '');
    text = text
        .replace(/¡Hola,\s*!/g, '¡Hola!')
        .replace(/\s+,/g, ',')
        .replace(/,\s*,/g, ',')
        .replace(/\ben\s*,/g, ',')
        .replace(/,\s*\./g, '.')
        .replace(/\ba\s*\./g, '.')
        .replace(/:\s*$/g, '.')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
    return text;
}
function renderAmbiguousDm(authorName, options, link) {
    const name = firstName(authorName);
    const list = options.slice(0, 4).map((p) => {
        const place = [p.referenceSector, p.cityName].filter(Boolean).join(', ');
        return `${TYPE_LABEL[p.propertyType].toLowerCase()}${place ? ` en ${place}` : ''}`;
    });
    return [
        `¡Hola${name ? `, ${name}` : ''}! Gracias por tu interés. Tenemos estas opciones: ${joinList(list)}.`,
        `¿Cuál te interesa? Escríbenos por aquí${link ? ` o a nuestro WhatsApp: ${link}` : '.'}`,
    ].join(' ');
}
const pickVariant = (variants, fallback) => {
    const list = (variants ?? []).map((v) => v.trim()).filter(Boolean);
    const pool = list.length ? list : fallback;
    return pool[Math.floor(Math.random() * pool.length)];
};
exports.pickVariant = pickVariant;
exports.TIKTOK_VARIABLES = ['usuario', 'ref_code'];
exports.DEFAULT_TIKTOK_REPLIES = [
    '¡Hola, {usuario}! Te pasamos toda la información por WhatsApp: escríbenos al link del perfil con el código {ref_code}',
    'Gracias por comentar. Escríbenos al WhatsApp del perfil con el código {ref_code} y te contamos todo.',
];
function validateTiktokReply(template) {
    const withoutVars = template.replace(/\{[a-z_]+\}/g, '');
    if (URL_LIKE.test(withoutVars) || /wa\.me/i.test(withoutVars)) {
        return 'Las respuestas de TikTok no pueden tener enlaces (TikTok oculta esos comentarios). Indica "el link del perfil".';
    }
    if (!template.includes('{ref_code}'))
        return 'Cada respuesta de TikTok debe incluir {ref_code}.';
    const estimated = template
        .replace(/\{usuario\}/g, '@' + 'u'.repeat(23))
        .replace(/\{ref_code\}/g, 'TK-XXXXX').length;
    if (estimated > 150)
        return `La respuesta es muy larga para TikTok (máximo unos ${150 - (estimated - template.length)} caracteres).`;
    const unknown = [...template.matchAll(/\{([a-z_]+)\}/g)]
        .map((m) => m[1])
        .filter((v) => !exports.TIKTOK_VARIABLES.includes(v));
    if (unknown.length)
        return `Variables no permitidas en TikTok: ${[...new Set(unknown)].map((v) => `{${v}}`).join(', ')}`;
    return null;
}
function renderTiktokReply(template, input) {
    const user = input.username ? `@${input.username.replace(/^@/, '')}` : '';
    return template
        .replace(/\{usuario\}/g, user)
        .replace(/\{ref_code\}/g, input.refCode)
        .replace(/¡Hola,\s*!/g, '¡Hola!')
        .replace(/[ \t]{2,}/g, ' ')
        .trim()
        .slice(0, 150);
}
//# sourceMappingURL=comment-dm.js.map