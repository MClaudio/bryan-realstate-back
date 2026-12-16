import { ConfigService } from '@nestjs/config';
export type N8nFlow = 'bre-11-responder-comentario-meta' | 'bre-13-responder-comentario-tiktok' | 'bre-15-listar-publicaciones' | 'bre-31-agente-clientes' | 'bre-35-polo' | 'bre-36-espejo-evolution' | 'bre-40-recordatorio-cita' | 'bre-43-seguimiento-lead' | 'bre-45-aviso-nueva-propiedad' | 'bre-cal-cancelar-evento';
export interface N8nCallResult<T = unknown> {
    ok: boolean;
    status: number;
    data?: T;
    error?: string;
}
export declare class N8nClientService {
    private readonly config;
    private readonly logger;
    constructor(config: ConfigService);
    get enabled(): boolean;
    signToken(flow: N8nFlow): string;
    call<T = unknown>(flow: N8nFlow, body: Record<string, unknown>, timeoutMs?: number): Promise<N8nCallResult<T>>;
}
