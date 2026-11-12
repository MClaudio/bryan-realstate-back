export declare const BATTERY_CITIES: string[];
export interface BatteryProperty {
    codigo: string;
    tipo: 'Terreno' | 'Casa' | 'Casa_y_terreno' | 'Departamento' | 'Finca' | 'Lote';
    ciudad: string;
    sector: string;
    direccion: string;
    terreno_m2: number;
    construccion_m2: number;
    topografia: 'Plano' | 'Semiplano' | 'Pendiente' | 'Mixto';
    zona: 'Urbano' | 'Rural' | 'Urbanizacion';
    servicios: string[];
    minutos_al_centro: number;
    precio_usd: number;
    caracteristicas: string;
    observaciones: string;
}
export declare const BATTERY_PROPERTIES: BatteryProperty[];
export declare const BATTERY_CLIENTS: Record<string, string>;
