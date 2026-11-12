export declare const normalizeText: (value: unknown) => string;
export declare const parseNumberToken: (raw: string) => number | null;
export declare const WORD_AMOUNT_PATTERN: RegExp;
export declare const wordsToNumber: (phrase: string) => number | null;
export declare const levenshtein: (a: string, b: string) => number;
export declare const escapeRegex: (value: string) => string;
export declare const formatUsd: (value: number) => string;
export declare const formatM2: (value: number) => string;
