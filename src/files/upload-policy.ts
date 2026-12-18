/**
 * Tipos de archivo que se pueden subir. La extensión decide el Content-Type con el que se guarda
 * y se sirve (no se confía en el que declara el navegador). Fuera quedan a propósito html, svg,
 * js, xml y ejecutables: servidos desde el dominio de la app ejecutarían código en la sesión.
 */
const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
  bmp: 'image/bmp',
};

const OTHER_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv',
  txt: 'text/plain',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
};

/** Imágenes cuyo contenido real se comprueba con sharp antes de guardarlas. */
export const VERIFIED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);

export const ALLOWED_EXTENSIONS = [...Object.keys(IMAGE_TYPES), ...Object.keys(OTHER_TYPES)];

export const extensionOf = (name: string | undefined | null): string => {
  const parts = String(name ?? '').toLowerCase().split('.');
  return parts.length > 1 ? (parts.pop() ?? '').replace(/[^a-z0-9]/g, '') : '';
};

export interface UploadType {
  ext: string;
  contentType: string;
  isImage: boolean;
}

/** null si la extensión no está permitida. */
export const uploadTypeOf = (name: string | undefined | null): UploadType | null => {
  const ext = extensionOf(name);
  if (IMAGE_TYPES[ext]) return { ext, contentType: IMAGE_TYPES[ext], isImage: true };
  if (OTHER_TYPES[ext]) return { ext, contentType: OTHER_TYPES[ext], isImage: false };
  return null;
};

export const isImagePath = (path: string): boolean => !!IMAGE_TYPES[extensionOf(path)];

export const UPLOAD_REJECTED_MESSAGE = `Tipo de archivo no permitido. Se aceptan: ${ALLOWED_EXTENSIONS.join(', ')}.`;
