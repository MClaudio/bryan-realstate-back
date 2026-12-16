export type FetchFn = typeof fetch;
export declare function callProvider<T>(fetchFn: FetchFn, url: string, init?: RequestInit, timeoutMs?: number): Promise<T>;
export declare const query: (params: Record<string, string | number | undefined | null>) => string;
