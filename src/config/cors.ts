/**
 * Orígenes que pueden llamar a la API desde un navegador: FRONT_URL, FRONTEND_URL, PUBLIC_URL y
 * los de CORS_ORIGINS (separados por coma). Fuera de producción se admite cualquiera (Vite, móviles en LAN).
 * Si en producción no hay ninguno configurado se mantiene el comportamiento anterior (cualquiera), con aviso al arrancar.
 */
export const allowedOrigins = (env: NodeJS.ProcessEnv = process.env): string[] => {
  const raw = [env.FRONT_URL, env.FRONTEND_URL, env.PUBLIC_URL, ...(env.CORS_ORIGINS ?? '').split(',')];
  const out = new Set<string>();
  for (const value of raw) {
    try {
      if (value?.trim()) out.add(new URL(value.trim()).origin);
    } catch {
      /* valor que no es URL: se ignora */
    }
  }
  return [...out];
};

export const isOriginAllowed = (origin: string | undefined, env: NodeJS.ProcessEnv = process.env): boolean => {
  // Sin cabecera Origin: no es una petición entre sitios de un navegador (curl, n8n, mismo origen).
  if (!origin) return true;
  if (env.NODE_ENV !== 'production') return true;
  const list = allowedOrigins(env);
  return list.length === 0 || list.includes(origin);
};

/** Formato que esperan tanto Express (enableCors) como socket.io. */
export const corsOrigin = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
): void => callback(null, isOriginAllowed(origin));
