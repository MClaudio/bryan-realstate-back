"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseClientCriteria = exports.parseFeatures = exports.FEATURE_PATTERNS = exports.parseUses = exports.USE_PATTERNS = exports.parseServices = exports.SERVICE_PATTERNS = exports.parseZones = exports.parseTopography = exports.parseLocation = exports.parseIntent = exports.parseTypes = exports.firstAreaInText = exports.parseArea = exports.AREA_PATTERN = exports.parseMoney = exports.expandAreaThousands = void 0;
const criteria_types_1 = require("./criteria.types");
const text_utils_1 = require("./text-utils");
const uniq = (items) => [...new Set(items)];
const AREA_UNIT_AFTER = /^\s*(m2|mt2|mts2|mts|mt|metros?|cuadrados|hectar[ei]as?|ha\b|cuadras?)/;
const expandAreaThousands = (text) => text
    .replace(/\b(\d{1,3})\s*mil\s+(\d{1,3})\s*(?=(metros|m2|mts|cuadrados)\b)/g, (_, thousands, rest) => `${Number(thousands) * 1000 + Number(rest)} `)
    .replace(/\b(\d{1,3})\s*mil\s*(?=(metros|m2|mts|cuadrados)\b)/g, (_, thousands) => `${Number(thousands) * 1000} `);
exports.expandAreaThousands = expandAreaThousands;
const COUNT_AFTER = /^\s*(min\b|minutos?|dormitorios?|cuartos?|habitaciones?|banos?|pisos?|plantas?|anos?|km|kilometros?|personas?|hijos?|parqueaderos?|departamentos?)/;
const MONEY_MAX_BEFORE = /\b(hasta|maximo|max\.?|tope( de)?|no mas de|menos de|presupuesto( maximo)?( de)?|cuenta con|dispone de|tiene|valor de|por|de unos|unos|alrededor de|cercano a|aproximadamente|precio( de)?)\s*(\$|usd)?\s*$/;
const MONEY_MIN_BEFORE = /\b(desde|minimo|mas de|a partir de|sobre los?)\s*(\$|usd)?\s*$/;
const MONEY_CONTEXT_BEFORE = /(presupuesto|precio|valor|pagar|credito|dolares|usd|\$|cuesta|costo|hasta|maximo|tope|financ)/;
const parseMoney = (text) => {
    const ambiguous = [];
    const hits = [];
    const consumed = [];
    const isConsumed = (index) => consumed.some(([from, to]) => index >= from && index < to);
    const RANGE = /\b(?:entre|de)\s+\$?\s*(\d[\d.,]*)\s*(mil|k|millon(?:es)?)?\s*(?:y|a|-)\s*\$?\s*(\d[\d.,]*)\s*(mil|k|millon(?:es)?)?\b/g;
    for (const m of text.matchAll(RANGE)) {
        const after = text.slice(m.index + m[0].length);
        if (AREA_UNIT_AFTER.test(after) || COUNT_AFTER.test(after))
            continue;
        const mult = (word) => !word ? 1 : word.startsWith('millon') ? 1_000_000 : 1000;
        const highMult = mult(m[4]);
        const lowMult = m[2] ? mult(m[2]) : highMult;
        const low = ((0, text_utils_1.parseNumberToken)(m[1]) ?? 0) * lowMult;
        const high = ((0, text_utils_1.parseNumberToken)(m[3]) ?? 0) * highMult;
        if (high >= 1000 && low > 0) {
            hits.push({ value: Math.round(low), kind: 'min' });
            hits.push({ value: Math.round(high), kind: 'max' });
            consumed.push([m.index, m.index + m[0].length]);
        }
    }
    for (const m of text.matchAll(text_utils_1.WORD_AMOUNT_PATTERN)) {
        const base = (0, text_utils_1.wordsToNumber)(m[1]);
        if (!base) {
            ambiguous.push('monto en palabras');
            continue;
        }
        const value = base * (m[2].startsWith('millon') ? 1_000_000 : 1000);
        const before = text.slice(Math.max(0, m.index - 30), m.index);
        hits.push({
            value: Math.round(value),
            kind: MONEY_MIN_BEFORE.test(before)
                ? 'min'
                : MONEY_MAX_BEFORE.test(before)
                    ? 'max'
                    : 'plain',
        });
        consumed.push([m.index, m.index + m[0].length]);
    }
    const NUMBER = /(\$|us\$|usd)?\s*(\d[\d.,]*)\s*(mil\b|k\b|millon(?:es)?\b|m\b)?\s*(dolares|dolar|usd|dls)?/g;
    for (const m of text.matchAll(NUMBER)) {
        const start = m.index + m[0].indexOf(m[2]);
        if (isConsumed(start))
            continue;
        const after = text.slice(m.index + m[0].length);
        const before = text.slice(Math.max(0, start - 30), start);
        const hasCurrency = Boolean(m[1] || m[4]);
        const multiplier = m[3]?.trim();
        if (!hasCurrency &&
            (AREA_UNIT_AFTER.test(after) || COUNT_AFTER.test(after)))
            continue;
        if (multiplier === 'm' && !hasCurrency)
            continue;
        const base = (0, text_utils_1.parseNumberToken)(m[2]);
        if (base === null)
            continue;
        const digits = m[2].replace(/\D/g, '');
        if (!hasCurrency && !multiplier && digits.length >= 9)
            continue;
        const factor = multiplier === 'mil' || multiplier === 'k'
            ? 1000
            : multiplier?.startsWith('millon') || multiplier === 'm'
                ? 1_000_000
                : 1;
        const value = Math.round(base * factor);
        if (!hasCurrency && factor === 1 && value >= 1900 && value <= 2100)
            continue;
        const moneyContext = MONEY_CONTEXT_BEFORE.test(before);
        const isMoney = hasCurrency || factor > 1 || value >= 5000;
        if (!isMoney) {
            if (moneyContext && value > 0 && value < 1000)
                ambiguous.push('monto sin unidad');
            continue;
        }
        if (value < 1000)
            continue;
        hits.push({
            value,
            kind: MONEY_MIN_BEFORE.test(before)
                ? 'min'
                : MONEY_MAX_BEFORE.test(before)
                    ? 'max'
                    : 'plain',
        });
    }
    const maxes = hits.filter((h) => h.kind === 'max').map((h) => h.value);
    const mins = hits.filter((h) => h.kind === 'min').map((h) => h.value);
    const plains = uniq(hits.filter((h) => h.kind === 'plain').map((h) => h.value));
    let max = maxes.length > 0 ? Math.max(...maxes) : null;
    if (max === null && plains.length > 0) {
        max = Math.max(...plains);
        if (plains.length > 1)
            ambiguous.push('varios montos');
    }
    const min = mins.length > 0 ? Math.min(...mins) : null;
    return {
        max,
        min: min !== null && max !== null && min > max ? null : min,
        ambiguous,
        values: uniq(hits.map((h) => h.value)),
    };
};
exports.parseMoney = parseMoney;
exports.AREA_PATTERN = /(\d[\d.,]*)\s*(m2|mt2|mts2|mts|mt|metros?(?:\s+cuadrados?)?|cuadrados|hectar[ei]as?|ha\b)/g;
const AREA_MAX_BEFORE = /\b(hasta|maximo|menos de|no mas de|no mayor a)\s*(unos\s+)?$/;
const AREA_DISTANCE_BEFORE = /\ba\s*(unos\s+)?$/;
const AREA_COMPARISON_BEFORE = /\b(mayor|superior|igual)\s+a\s*$/;
const AREA_DISTANCE_AFTER = /^\s*(de|del)\s+(la|el|las|los)?\s*(via|carretera|centro|parque|calle|escuela|iglesia|rio|vía|avenida|panamericana|entrada|ciudad)/;
const CONSTRUCTION_NEAR = /construccion|construida|construido|edificad/;
const parseArea = (text) => {
    const mins = [];
    const maxes = [];
    const constructions = [];
    const values = [];
    const half = /\bmedia\s+hectar[ei]a\b/.exec(text);
    if (half) {
        mins.push(5000);
        values.push(5000);
    }
    const RANGE = /\bentre\s+(\d[\d.,]*)\s*(?:m2|mts|metros)?\s*(?:y|a|-)\s*(\d[\d.,]*)\s*(m2|mt2|mts2|mts|metros?(?:\s+cuadrados?)?|hectar[ei]as?|ha\b)/g;
    const ranged = [];
    for (const m of text.matchAll(RANGE)) {
        const factor = /^h/.test(m[3]) ? 10_000 : 1;
        const low = (0, text_utils_1.parseNumberToken)(m[1]);
        const high = (0, text_utils_1.parseNumberToken)(m[2]);
        if (low && high) {
            mins.push(Math.round(low * factor));
            maxes.push(Math.round(high * factor));
            values.push(Math.round(low * factor), Math.round(high * factor));
            ranged.push(m.index + m[0].indexOf(m[2]));
        }
    }
    for (const m of text.matchAll(exports.AREA_PATTERN)) {
        if (ranged.includes(m.index))
            continue;
        const before = text.slice(Math.max(0, m.index - 30), m.index);
        const after = text.slice(m.index + m[0].length);
        if ((AREA_DISTANCE_BEFORE.test(before) &&
            !AREA_COMPARISON_BEFORE.test(before)) ||
            AREA_DISTANCE_AFTER.test(after))
            continue;
        const hectares = /^h/.test(m[2]);
        const base = (0, text_utils_1.parseNumberToken)(m[1]);
        if (!base)
            continue;
        const value = Math.round(hectares ? base * 10_000 : base);
        values.push(value);
        const around = `${before.slice(-25)} ${after.slice(0, 25)}`;
        if (CONSTRUCTION_NEAR.test(around))
            constructions.push(value);
        else if (AREA_MAX_BEFORE.test(before))
            maxes.push(value);
        else
            mins.push(value);
    }
    return {
        minLand: mins.length > 0 ? Math.min(...mins) : null,
        maxLand: maxes.length > 0 ? Math.max(...maxes) : null,
        minConstruction: constructions.length > 0 ? Math.min(...constructions) : null,
        values: uniq(values),
    };
};
exports.parseArea = parseArea;
const firstAreaInText = (text) => {
    for (const m of text.matchAll(exports.AREA_PATTERN)) {
        const before = text.slice(Math.max(0, m.index - 30), m.index);
        const after = text.slice(m.index + m[0].length);
        if ((AREA_DISTANCE_BEFORE.test(before) &&
            !AREA_COMPARISON_BEFORE.test(before)) ||
            AREA_DISTANCE_AFTER.test(after))
            continue;
        const base = (0, text_utils_1.parseNumberToken)(m[1]);
        if (base)
            return Math.round(/^h/.test(m[2]) ? base * 10_000 : base);
    }
    return null;
};
exports.firstAreaInText = firstAreaInText;
const LAND = ['Terreno', 'Lote', 'Finca'];
const HOUSE = ['Casa', 'Casa_y_terreno'];
const parseTypes = (text) => {
    let rest = ` ${text} `;
    const types = [];
    const uses = [];
    const features = [];
    const BUILD = /\b(?:para\s+)?(?:construir|construccion de|edificar|hacer|levantar)\s+(?:una\s+|su\s+|la\s+|mi\s+|un\s+)?(casa|vivienda|villa|quinta|cabana|departamento|local)s?\b/g;
    for (const m of rest.matchAll(BUILD)) {
        uses.push(['quinta', 'cabana'].includes(m[1])
            ? 'recreacion'
            : m[1] === 'local'
                ? 'comercial'
                : 'vivienda');
    }
    rest = rest.replace(BUILD, ' ');
    if (/\b(terrenos?|lotes?|solar(es)?)\b/.test(rest)) {
        const FOR = /\bpara\s+(?:una\s+|un\s+)?(villa|quinta|cabana|casa)s?(?:\s+(?:o|y)\s+(?:una\s+|un\s+)?(villa|quinta|cabana|casa)s?)?\b/g;
        for (const m of rest.matchAll(FOR)) {
            for (const w of [m[1], m[2]].filter(Boolean)) {
                uses.push(['quinta', 'cabana'].includes(w) ? 'recreacion' : 'vivienda');
            }
        }
        rest = rest.replace(FOR, ' ');
    }
    const HOUSE_WITH_LAND = /\b(casas?|viviendas?)\s+(?:\w+\s+){0,6}(con|y)\s+(?:un\s+poco\s+de\s+|poco\s+de\s+|poco\s+|amplio\s+|un\s+|gran\s+)?(terrenos?|patio|jardin(es)?|lotes?|espacios?\s+verdes?)\b|\bterrenos?\s+con\s+(casa|vivienda)s?\b/g;
    if (HOUSE_WITH_LAND.test(rest)) {
        types.push('Casa_y_terreno', 'Casa');
        rest = rest.replace(HOUSE_WITH_LAND, ' casa_con_terreno ');
    }
    rest = rest.replace(/\b(area|superficie|metros)\s+(del|de)\s+terreno\b/g, ' ');
    const WITH_APARTMENTS = /\bcon\s+(?:\w+\s+){0,3}departamentos?\b|\bposibles?\s+departamentos?\b|\b(?:tiene|tenga|tener|sea)\s+(?:\w+\s+){0,2}departamentos?\b|\bo\s+de\s+departamentos?\b/g;
    if (WITH_APARTMENTS.test(rest)) {
        features.push('departamentos');
        rest = rest.replace(WITH_APARTMENTS, ' ');
    }
    if (/\b(casas?|viviendas?|villas?|chalet)\b/.test(rest))
        types.push(...HOUSE);
    if (/\b(terrenos?|lotes?|solar(es)?|tierras?)\b/.test(rest))
        types.push(...LAND);
    if (/\b(departamentos?|dptos?|deptos?|suites?|apartamentos?|minidepartamentos?)\b/.test(rest))
        types.push('Departamento');
    if (/\b(fincas?|quintas?|haciendas?)\b/.test(rest))
        types.push('Finca');
    const generic = types.length === 0 &&
        /\b(propiedad(es)?|inmuebles?|bien(es)? raic(es)?|bienes)\b/.test(rest);
    return { types: uniq(types), generic, uses, features };
};
exports.parseTypes = parseTypes;
const SELLER = /\b(para (la )?venta|para vender|quiere vender|desea vender|busca vender|necesita vender|vend(e|o) (un|una|su|sus|el|la|terreno|casa|lote|propiedad)|esta vendiendo|vendiendo|ofrece (un|una|su|en venta)|tiene (un|una|unos|unas)? ?\w+ (para|en) venta|tiene (un|una)? ?(terreno|casa|lote|propiedad|finca|departamento) (para|en) (vender|venta))\b/;
const BUYER = /\b(compra|comprar|adquirir|invertir|inversion|busca|buscando|interesad[oa]|necesita (un|una|terreno|casa|lote)|quiere (un|una|terreno|casa|lote|comprar)|desea (un|una|comprar))\b/;
const NOT_LOOKING = /\b(ya compro|ya adquirio|ya no busca|no esta interesad[oa]|no le interesa|ya no le interesa|no busca nada)\b/;
const PAST_RELATION = /\b((me|le|nos|que)\s+compro|compro\s+(un|una|el|la)|(se|que)\s+vendio|vendio\s+(con|un|una|el|la|su)|vendid[oa]s?|duen[oa]s?\s+(de|del))\b/;
const SEARCHING = /\b(busca|buscando|interesad[oa]|interes en|quiere|desea|necesita|le interesa|le interesan)\b/;
const parseIntent = (text) => {
    if (NOT_LOOKING.test(text))
        return { intent: 'OTRO', ambiguous: false };
    if (PAST_RELATION.test(text) && !SEARCHING.test(text))
        return { intent: 'OTRO', ambiguous: false };
    const seller = SELLER.test(text);
    const buyer = BUYER.test(text);
    if (seller && !buyer)
        return { intent: 'VENDE', ambiguous: false };
    return { intent: 'COMPRA', ambiguous: seller && buyer };
};
exports.parseIntent = parseIntent;
const NEGATION_BEFORE = /(\bno\b|excepto|menos|salvo|\bni\b)\s+(en\s+|por\s+|de\s+)?(el\s+)?$/;
const OUTSIDE_BEFORE = /(fuera de|afuera de)\s*$/;
const PLACE_STOPWORDS = new Set([
    'ecuador',
    'azuay',
    'zona',
    'el',
    'la',
    'los',
    'las',
    'centro',
    'ciudad',
    'canton',
    'provincia',
    'venta',
    'buen',
    'buena',
    'lugar',
    'sector',
    'parte',
    'efectivo',
    'credito',
    'cuotas',
    'plano',
    'semiplano',
    'urbano',
    'rural',
    'esquina',
    'vivienda',
    'casa',
    'terreno',
    'lote',
]);
const parseLocation = (text, originalText, context) => {
    const cities = [];
    const excluded = [];
    const sectors = [];
    const ambiguous = [];
    const knownPlaces = new Set();
    const cityEntries = context.cities.map((name) => ({
        name,
        norm: (0, text_utils_1.normalizeText)(name),
    }));
    for (const { name, norm } of cityEntries) {
        knownPlaces.add(norm);
        const hits = [
            ...text.matchAll(new RegExp(`\\b${(0, text_utils_1.escapeRegex)(norm)}\\b`, 'g')),
        ].map((m) => m.index);
        if (hits.length === 0 && norm.length >= 6 && !norm.includes(' ')) {
            for (const m of text.matchAll(/\b[a-z]{5,}\b/g)) {
                if ((0, text_utils_1.levenshtein)(m[0], norm) <= 1 && !PLACE_STOPWORDS.has(m[0]))
                    hits.push(m.index);
            }
        }
        for (const index of hits) {
            const before = text.slice(Math.max(0, index - 20), index);
            if (NEGATION_BEFORE.test(before))
                excluded.push(name);
            else {
                if (OUTSIDE_BEFORE.test(before))
                    ambiguous.push(`"fuera de ${name}"`);
                cities.push(name);
            }
        }
    }
    for (const sector of context.sectors) {
        const norm = (0, text_utils_1.normalizeText)(sector).replace(/^(sector|barrio|comunidad|parroquia|ciudadela)\s+(de\s+)?/, '');
        if (norm.length < 4 || knownPlaces.has(norm))
            continue;
        knownPlaces.add(norm);
        if (new RegExp(`\\b${(0, text_utils_1.escapeRegex)(norm)}\\b`).test(text))
            sectors.push(sector);
    }
    const PLACE = /\b(?:en|por|sector(?: de)?|parroquia|comunidad(?: de)?|barrio)\s+(?:el\s+|la\s+|los\s+|las\s+|san\s+|santa\s+)?(?!sector\b|parroquia\b|comunidad\b|barrio\b)([a-zñ]{4,})\b/g;
    for (const m of text.matchAll(PLACE)) {
        const word = m[1];
        const explicit = /^(sector|parroquia|comunidad|barrio)/.test(m[0]);
        const capitalized = new RegExp(`\\b${(0, text_utils_1.escapeRegex)(word)}\\b`, 'i').exec(originalText.normalize('NFD').replace(/[̀-ͯ]/g, ''));
        const looksLikeName = capitalized ? /^[A-Z]/.test(capitalized[0]) : false;
        if (PLACE_STOPWORDS.has(word))
            continue;
        if ([...knownPlaces].some((p) => p.split(' ').includes(word)))
            continue;
        if (explicit || looksLikeName) {
            ambiguous.push(`lugar desconocido "${word}"`);
            sectors.push(word.charAt(0).toUpperCase() + word.slice(1));
        }
    }
    const broadened = cities.length > 0 &&
        /\b(o|y)\s+(en\s+)?(los\s+|las\s+|sus\s+)?(alrededores|afueras|cercanias)\b/.test(text);
    if (broadened)
        sectors.length = 0;
    const minutes = /\b(?:a|hasta)\s+(?:unos\s+|maximo\s+|no mas de\s+)?(\d{1,3})\s*(?:min\b|minutos?)/.exec(text);
    const nearCenter = /\b(cerca (del|al) centro|centric[oa]|en el centro|centro de (la ciudad|\w+)|en la ciudad)\b/.test(text);
    if (uniq(cities).length > 1 && /\bsi\s+(es|tiene|esta|hay)\b/.test(text))
        ambiguous.push('varias ciudades con condiciones');
    return {
        cities: uniq(cities),
        excluded: uniq(excluded),
        sectors: uniq(sectors),
        maxMinutes: minutes ? Number(minutes[1]) : null,
        nearCenter,
        ambiguous: uniq(ambiguous),
    };
};
exports.parseLocation = parseLocation;
const parseTopography = (text) => {
    if (/\bsemi\s?-?plan[oa]s?\b/.test(text))
        return ['Plano', 'Semiplano'];
    if (/\bplan[oa]s?\b/.test(text))
        return ['Plano'];
    if (/\b(con pendiente|inclinad[oa]|en ladera)\b/.test(text))
        return ['Pendiente'];
    return [];
};
exports.parseTopography = parseTopography;
const parseZones = (text) => {
    if (/\bfuera de (la )?zona urbana\b/.test(text))
        return ['Rural'];
    if (/\b(cerca|cercan[oa]|proxim[oa]|junto|a lado)\s+(de|a)\s+(la\s+)?zona urbana\b/.test(text))
        return [];
    if (/\burbanizacion\b/.test(text))
        return ['Urbanizacion'];
    if (/\b(zona urbana|urban[oa]s?)\b/.test(text))
        return ['Urbano', 'Urbanizacion'];
    if (/\b(zona rural|rural(es)?)\b/.test(text))
        return ['Rural'];
    return [];
};
exports.parseZones = parseZones;
exports.SERVICE_PATTERNS = {
    riego: /\b(agua de riego|riego)\b/,
    agua: /\b(agua potable|agua(?! de riego))\b/,
    luz: /\b(luz|energia electrica|electricidad)\b/,
    alcantarillado: /\b(alcantarillado|desague)\b/,
    internet: /\binternet\b/,
    telefono: /\b(telefono|linea telefonica)\b/,
};
const parseServices = (text) => {
    const services = Object.entries(exports.SERVICE_PATTERNS)
        .filter(([, re]) => re.test(text))
        .map(([key]) => key);
    if (/\bservicios basicos\b/.test(text))
        services.push('agua', 'luz');
    return uniq(services);
};
exports.parseServices = parseServices;
exports.USE_PATTERNS = {
    agricola: /\b(sembrar|siembra|cultiv\w*|agricol\w*|frutales|ganad\w*|huerto|chacra)\b/,
    inversion: /\b(invertir|inversion)\b/,
    comercial: /\b(comercial(es)?|negocio|local|mecanica|taller|rentas?|rentera|rentable|airbnb|arriendo)\b/,
    recreacion: /\b(quinta|cabana|glamping|vacacional|descanso|fin de semana|recreacion)\b/,
    vivienda: /\b(para vivir|vivienda|construir)\b/,
};
const parseUses = (text) => Object.entries(exports.USE_PATTERNS)
    .filter(([, re]) => re.test(text))
    .map(([key]) => key);
exports.parseUses = parseUses;
exports.FEATURE_PATTERNS = {
    dormitorios: /\b\d?\s*(dormitorios?|habitaciones?|cuartos?|recamaras?)\b/,
    banos: /\b\d?\s*banos?\b/,
    jardin: /\b(jardin(es)?|espacios? verdes?|areas? verdes?|patio)\b/,
    parqueadero: /\b(parqueaderos?|garajes?|cocheras?|estacionamiento)\b/,
    frutales: /\b(frutales|arboles frutales)\b/,
    vista: /\b(vista|mirador)\b/,
    piscina: /\bpiscina\b/,
    'local comercial': /\blocal(es)? comercial(es)?\b/,
    'acceso vial': /\b(junto a la via|via principal|via asfaltada|acceso vehicular|carretera|avenidas? principal(es)?|via de acceso)\b/,
};
const parseFeatures = (text) => Object.entries(exports.FEATURE_PATTERNS)
    .filter(([, re]) => re.test(text))
    .map(([key]) => key);
exports.parseFeatures = parseFeatures;
const parseClientCriteria = (interestDescription, notes, context) => {
    const original = [interestDescription, notes]
        .map((t) => (t ?? '').trim())
        .filter(Boolean)
        .join('. ');
    const text = (0, exports.expandAreaThousands)((0, text_utils_1.normalizeText)(original));
    const criteria = (0, criteria_types_1.emptyCriteria)();
    const ambiguities = [];
    if (!text)
        return { criteria, ambiguities, knownNumbers: [] };
    const intent = (0, exports.parseIntent)(text);
    criteria.intent = intent.intent;
    if (intent.ambiguous)
        ambiguities.push('vende y compra');
    const types = (0, exports.parseTypes)(text);
    criteria.acceptedTypes = types.types;
    criteria.genericType = types.generic;
    if (criteria.intent === 'COMPRA' &&
        types.types.length === 0 &&
        !types.generic)
        ambiguities.push('sin tipo de propiedad');
    const location = (0, exports.parseLocation)(text, original, context);
    criteria.acceptedCities = location.cities;
    criteria.excludedCities = location.excluded;
    criteria.acceptedSectors = location.sectors;
    criteria.maxMinutesCenter = location.maxMinutes;
    criteria.nearCenter = location.nearCenter;
    ambiguities.push(...location.ambiguous);
    const area = (0, exports.parseArea)(text);
    criteria.minLandM2 = area.minLand;
    criteria.maxLandM2 = area.maxLand;
    criteria.minConstructionM2 = area.minConstruction;
    const money = (0, exports.parseMoney)(text);
    criteria.maxBudgetUsd = money.max;
    criteria.minBudgetUsd = money.min;
    ambiguities.push(...money.ambiguous);
    criteria.topographies = (0, exports.parseTopography)(text);
    criteria.zones = (0, exports.parseZones)(text);
    criteria.requiredServices = (0, exports.parseServices)(text);
    criteria.uses = uniq([...types.uses, ...(0, exports.parseUses)(text)]);
    criteria.wantedFeatures = uniq([...types.features, ...(0, exports.parseFeatures)(text)]);
    return {
        criteria,
        ambiguities: uniq(ambiguities),
        knownNumbers: uniq([...money.values, ...area.values]),
    };
};
exports.parseClientCriteria = parseClientCriteria;
//# sourceMappingURL=criteria-parser.js.map