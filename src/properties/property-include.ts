/** Relations loaded with a property across the properties module. */
export const propertyInclude = {
  city: {
    select: {
      id: true,
      name: true,
    },
  },
  advisor: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
    },
  },
  negotiationClient: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
    },
  },
  files: {
    orderBy: [
      { sortOrder: 'asc' as const },
      { createdAt: 'asc' as const },
    ],
    include: {
      file: true,
    },
  },
};

/**
 * Campos que salen por las rutas SIN sesión (/properties/public, /featured, /public/:id).
 * Lista explícita: un campo nuevo del modelo no se publica hasta añadirlo aquí.
 * Nunca incluir: owner, minPrice, maxPrice, commission, salePrice, observations,
 * negotiationClient ni archivos de tipo "document".
 */
export const publicPropertySelect = {
  id: true,
  code: true,
  address: true,
  referenceSector: true,
  locationUrl: true,
  constructionArea: true,
  landArea: true,
  hasBasicServices: true,
  basicServices: true,
  features: true,
  propertyType: true,
  constructionYears: true,
  latitude: true,
  longitude: true,
  topography: true,
  zone: true,
  cityTime: true,
  publicShortDescription: true,
  publicLongDescription: true,
  status: true,
  price: true,
  isPublic: true,
  isFeatured: true,
  facebookUrl: true,
  tiktokUrl: true,
  instagramUrl: true,
  youtubeUrl: true,
  createdAt: true,
  updatedAt: true,
  city: { select: { id: true, name: true } },
  advisor: { select: { id: true, firstName: true, lastName: true } },
  files: {
    where: { fileType: 'image' as const },
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
    select: {
      fileType: true,
      sortOrder: true,
      file: { select: { id: true, path: true, originalName: true, size: true } },
    },
  },
};
