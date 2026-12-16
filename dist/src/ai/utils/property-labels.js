"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stringList = exports.cleanText = exports.positiveNumber = exports.toFiniteNumber = exports.propertyEnumLabel = void 0;
const ENUM_LABELS = {
    Casa_y_terreno: 'Casa y terreno',
    Urbanizacion: 'Urbanización',
};
const propertyEnumLabel = (value) => value ? (ENUM_LABELS[value] ?? value.replace(/_/g, ' ')) : undefined;
exports.propertyEnumLabel = propertyEnumLabel;
const toFiniteNumber = (value) => {
    if (value === null || value === undefined || value === '')
        return null;
    const parsed = Number(String(value));
    return Number.isFinite(parsed) ? parsed : null;
};
exports.toFiniteNumber = toFiniteNumber;
const positiveNumber = (value) => {
    const n = (0, exports.toFiniteNumber)(value);
    return n !== null && n > 0 ? n : undefined;
};
exports.positiveNumber = positiveNumber;
const cleanText = (value) => {
    const text = value?.replace(/\s+/g, ' ').trim();
    return text ? text : undefined;
};
exports.cleanText = cleanText;
const stringList = (value) => Array.isArray(value)
    ? value.filter((s) => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
    : [];
exports.stringList = stringList;
//# sourceMappingURL=property-labels.js.map