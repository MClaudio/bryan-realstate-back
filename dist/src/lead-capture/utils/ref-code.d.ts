import { LeadChannel } from '@prisma/client';
export declare const REF_CODE_REGEX: RegExp;
export declare const refPrefixFor: (channel: LeadChannel) => "FB" | "IG" | "TK" | "WA";
export declare const generateRefCode: (channel: LeadChannel) => string;
export declare const findRefCode: (text: string | null | undefined) => string | null;
