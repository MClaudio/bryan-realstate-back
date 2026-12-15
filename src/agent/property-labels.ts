import type { PropertyType } from '@prisma/client';

/** Nombre legible del tipo de propiedad (lo que el asistente y los eventos de agenda muestran). */
export const TYPE_LABEL: Record<PropertyType, string> = {
  Casa: 'Casa',
  Terreno: 'Terreno',
  Casa_y_terreno: 'Casa y terreno',
  Departamento: 'Departamento',
  Finca: 'Finca',
  Lote: 'Lote',
};
