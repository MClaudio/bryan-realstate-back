export declare const propertyEnumLabel: (value?: string | null) => string | undefined;
export type NumberLike = number | string | {
    toString(): string;
} | null | undefined;
export declare const toFiniteNumber: (value: NumberLike) => number | null;
export declare const positiveNumber: (value: NumberLike) => number | undefined;
export declare const cleanText: (value?: string | null) => string | undefined;
export declare const stringList: (value: unknown) => string[];
