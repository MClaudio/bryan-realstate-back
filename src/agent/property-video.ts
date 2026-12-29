const VIDEO_HOSTS = ['facebook.com', 'fb.watch', 'tiktok.com'];

/** El video de una propiedad es su publicación: la de Facebook y, si no hay, la de TikTok. Nunca las dos. */
export const propertyVideoUrl = (p: {
  facebookUrl: string | null;
  tiktokUrl: string | null;
}): string | null => {
  for (const raw of [p.facebookUrl, p.tiktokUrl]) {
    const url = raw?.trim();
    if (!url) continue;
    try {
      const { hostname, protocol } = new URL(url);
      const host = hostname.toLowerCase();
      if (
        protocol === 'https:' &&
        VIDEO_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
      )
        return url;
    } catch {
      /* no es un enlace: se prueba el siguiente */
    }
  }
  return null;
};
