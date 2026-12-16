"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.profileHash = exports.BLOCK_END = exports.BLOCK_START = exports.PROFILE_FIELDS = void 0;
exports.mergeProfile = mergeProfile;
exports.renderProfile = renderProfile;
exports.upsertAssistantBlock = upsertAssistantBlock;
exports.appendAssistantNote = appendAssistantNote;
exports.sanitizePreferences = sanitizePreferences;
exports.mergePreferences = mergePreferences;
exports.preferencesSummary = preferencesSummary;
const crypto_1 = require("crypto");
exports.PROFILE_FIELDS = [
    'tipo',
    'zonas',
    'presupuesto_min',
    'presupuesto_max',
    'uso',
    'area_min_m2',
    'servicios',
    'caracteristicas',
    'plazo',
    'pago',
    'familia',
    'descartes',
    'otros',
];
const LIST_FIELDS = ['zonas', 'servicios', 'caracteristicas', 'descartes', 'otros'];
exports.BLOCK_START = '— Captado por el asistente';
exports.BLOCK_END = '— Fin de lo captado por el asistente —';
const asList = (v) => (Array.isArray(v) ? v : [v])
    .map((x) => String(x ?? '').trim())
    .filter(Boolean);
function mergeProfile(current, facts) {
    const profile = { ...(current ?? {}) };
    const changed = [];
    for (const fact of facts) {
        if (!exports.PROFILE_FIELDS.includes(fact.field))
            continue;
        if (LIST_FIELDS.includes(fact.field)) {
            const before = asList(profile[fact.field]);
            const merged = [...new Set([...before, ...asList(fact.value)])];
            if (merged.length !== before.length) {
                profile[fact.field] = merged;
                changed.push(fact.field);
            }
        }
        else {
            const value = typeof fact.value === 'number' ? fact.value : asList(fact.value).join(', ');
            if (value !== '' && profile[fact.field] !== value) {
                profile[fact.field] = value;
                changed.push(fact.field);
            }
        }
    }
    return { profile, changed };
}
const profileHash = (profile) => (0, crypto_1.createHash)('sha256')
    .update(JSON.stringify(Object.keys(profile).sort().map((k) => [k, profile[k]])))
    .digest('hex');
exports.profileHash = profileHash;
const usd = (n) => typeof n === 'number' ? `USD ${n.toLocaleString('es-EC')}` : String(n);
function renderProfile(p) {
    const parts = [];
    const zonas = asList(p.zonas);
    const head = [
        p.tipo ? `Busca ${String(p.tipo).toLowerCase()}` : 'Busca propiedad',
        p.uso ? `para ${p.uso}` : '',
        zonas.length ? `en ${zonas.join(', ')}` : '',
    ]
        .filter(Boolean)
        .join(' ');
    parts.push(head);
    if (p.presupuesto_min && p.presupuesto_max) {
        parts.push(`presupuesto entre ${usd(p.presupuesto_min)} y ${usd(p.presupuesto_max)}`);
    }
    else if (p.presupuesto_max)
        parts.push(`hasta ${usd(p.presupuesto_max)}`);
    else if (p.presupuesto_min)
        parts.push(`desde ${usd(p.presupuesto_min)}`);
    if (p.area_min_m2)
        parts.push(`mínimo ${p.area_min_m2} m2`);
    const servicios = asList(p.servicios);
    if (servicios.length)
        parts.push(`con ${servicios.join(', ')}`);
    const caracteristicas = asList(p.caracteristicas);
    if (caracteristicas.length)
        parts.push(caracteristicas.join(', '));
    let text = parts.join(', ') + '.';
    if (p.plazo)
        text += ` Plazo de compra: ${p.plazo}.`;
    if (p.pago)
        text += ` Forma de pago: ${p.pago}.`;
    if (p.familia)
        text += ` ${p.familia}.`;
    const descartes = asList(p.descartes);
    if (descartes.length)
        text += ` Descartó: ${descartes.join('; ')}.`;
    const otros = asList(p.otros);
    if (otros.length)
        text += ` ${otros.join('. ')}.`;
    return text.replace(/\s+/g, ' ').trim();
}
const ecDate = (d) => new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 10).split('-').reverse().join('/');
function upsertAssistantBlock(existing, profile, now = new Date()) {
    const block = `${exports.BLOCK_START} (actualizado ${ecDate(now)}) —\n${renderProfile(profile)}\n${exports.BLOCK_END}`;
    const text = existing ?? '';
    const start = text.indexOf(exports.BLOCK_START);
    const end = text.indexOf(exports.BLOCK_END);
    if (start >= 0 && end > start) {
        return (text.slice(0, start) + block + text.slice(end + exports.BLOCK_END.length)).trim();
    }
    return [text.trim(), block].filter(Boolean).join('\n\n');
}
function appendAssistantNote(notes, text, quote, now = new Date()) {
    const current = notes ?? '';
    const body = `Restricción de contacto: ${text.trim().replace(/\.$/, '')}.`;
    if (current.includes(body))
        return current;
    const q = quote ? ` (Mensaje del cliente: "${quote.trim().slice(0, 160)}")` : '';
    return [current.trim(), `[Asistente ${ecDate(now)}] ${body}${q}`].filter(Boolean).join('\n');
}
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
function sanitizePreferences(input) {
    const p = (input ?? {});
    const out = {};
    if (Array.isArray(p.no_contact_windows)) {
        out.no_contact_windows = p.no_contact_windows
            .map((w) => w)
            .filter((w) => Array.isArray(w.days) && HHMM.test(String(w.from)) && HHMM.test(String(w.to)))
            .map((w) => ({
            days: w.days.map(Number).filter((d) => d >= 1 && d <= 7),
            from: String(w.from),
            to: String(w.to),
        }))
            .filter((w) => w.days.length);
    }
    if (Array.isArray(p.allowed_days)) {
        const days = p.allowed_days.map(Number).filter((d) => d >= 1 && d <= 7);
        if (days.length)
            out.allowed_days = [...new Set(days)].sort();
    }
    if (['whatsapp', 'llamada', 'correo'].includes(String(p.preferred_channel))) {
        out.preferred_channel = p.preferred_channel;
    }
    if (typeof p.no_calls === 'boolean')
        out.no_calls = p.no_calls;
    if (typeof p.no_contact_until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.no_contact_until)) {
        out.no_contact_until = p.no_contact_until;
    }
    return out;
}
function mergePreferences(a, b) {
    const base = sanitizePreferences(a);
    return {
        ...base,
        ...b,
        no_contact_windows: [...(base.no_contact_windows ?? []), ...(b.no_contact_windows ?? [])],
    };
}
function preferencesSummary(p) {
    if (!p)
        return null;
    const days = ['', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
    const parts = [];
    if (p.allowed_days?.length)
        parts.push(`solo ${p.allowed_days.map((d) => days[d]).join(', ')}`);
    for (const w of p.no_contact_windows ?? []) {
        parts.push(`no contactar ${w.days.map((d) => days[d]).join(', ')} ${w.from}–${w.to}`);
    }
    if (p.no_calls)
        parts.push('no llamar, solo mensajes');
    if (p.preferred_channel)
        parts.push(`prefiere ${p.preferred_channel}`);
    if (p.no_contact_until)
        parts.push(`no contactar antes del ${p.no_contact_until}`);
    return parts.length ? `⚠️ ${parts.join('; ')}` : null;
}
//# sourceMappingURL=client-profile.js.map