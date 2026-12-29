/** Dominios que el agente puede incluir en sus respuestas (el validador bloquea cualquier otro). */
export const allowedHosts = (): string[] => {
  const own = [process.env.PUBLIC_URL, process.env.FRONT_URL, process.env.FRONTEND_URL]
    .map((u) => {
      try {
        return u ? new URL(u).hostname : null;
      } catch {
        return null;
      }
    })
    .filter((h): h is string => !!h);
  return [
    ...new Set([
      ...own,
      'wa.me',
      'google.com',
      'maps.google.com',
      'goo.gl',
      'maps.app.goo.gl',
      'amazonaws.com',
      'facebook.com',
      'fb.watch',
      'instagram.com',
      'tiktok.com',
      'youtube.com',
    ]),
  ];
};
