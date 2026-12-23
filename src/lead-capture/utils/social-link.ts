import { SocialPlatform } from '@prisma/client';

export interface SocialLink {
  platform: SocialPlatform;
  url: string;
}

const HOSTS: [RegExp, SocialPlatform][] = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.watch|fb\.me)$/i, SocialPlatform.FACEBOOK],
  [/(^|\.)instagram\.com$/i, SocialPlatform.INSTAGRAM],
  [/(^|\.)tiktok\.com$/i, SocialPlatform.TIKTOK],
];

const parse = (url: string | null | undefined): URL | null => {
  try {
    return new URL(String(url ?? '').trim());
  } catch {
    return null;
  }
};

export const socialPlatformOf = (url: string): SocialPlatform | null => {
  const host = parse(url)?.hostname ?? '';
  return HOSTS.find(([re]) => re.test(host))?.[1] ?? null;
};

/** "l.facebook.com/l.php?u=…", "l.instagram.com/?u=…" y "facebook.com/login/?next=…" envuelven el enlace real. */
export const unwrapUrl = (url: string): string => {
  const u = parse(url);
  if (!u || !socialPlatformOf(url)) return url;
  const inner =
    /^\/l\.php/.test(u.pathname) || /^l\./i.test(u.hostname)
      ? u.searchParams.get('u')
      : /^\/(login|accounts\/login)/.test(u.pathname)
        ? u.searchParams.get('next')
        : null;
  if (!inner) return url;
  try {
    return new URL(inner, u.origin).toString();
  } catch {
    return url;
  }
};

/** Enlaces que no llevan el id de la publicación: hay que seguir su redirección. */
export const isShortLink = (url: string): boolean => {
  const u = parse(url);
  if (!u) return false;
  return (
    /(^|\.)(fb\.watch|fb\.me)$/i.test(u.hostname) ||
    /^(vm|vt)\.tiktok\.com$/i.test(u.hostname) ||
    /^\/share\/./.test(u.pathname) ||
    (/tiktok\.com$/i.test(u.hostname) && /^\/t\/./.test(u.pathname))
  );
};

/**
 * Identificadores de la publicación dentro de su URL. Dos URLs son la misma publicación si comparten alguno.
 * No se incluyen los ids de la página, del grupo ni del álbum: son iguales en publicaciones distintas.
 */
export const postKeys = (url: string | null | undefined): Set<string> => {
  const keys = new Set<string>();
  const u = parse(url);
  const platform = url ? socialPlatformOf(url) : null;
  if (!u || !platform) return keys;
  const segments = u.pathname.split('/').filter(Boolean);

  if (platform === SocialPlatform.INSTAGRAM) {
    const i = segments.findIndex((s) => /^(p|reels?|tv)$/.test(s));
    if (i >= 0 && /^[\w-]{5,}$/.test(segments[i + 1] ?? ''))
      keys.add(segments[i + 1]);
    return keys;
  }
  if (platform === SocialPlatform.TIKTOK) {
    const id = /\/(?:video|photo)\/(\d{6,})/.exec(u.pathname)?.[1];
    if (id) keys.add(id);
    return keys;
  }

  // facebook.com/people/<nombre>/<id> es un perfil, no una publicación.
  if (segments[0] === 'people') return keys;
  const isId = (s: string | null | undefined): s is string =>
    /^(\d{8,}|pfbid\w{10,})$/.test(s ?? '');
  segments.forEach((s, i) => {
    if (i > 0 && segments[i - 1] !== 'groups' && isId(s)) keys.add(s);
  });
  for (const param of ['story_fbid', 'fbid', 'v', 'multi_permalinks']) {
    const value = u.searchParams.get(param);
    if (isId(value)) keys.add(value);
  }
  return keys;
};

/** Publicaciones enlazadas en los textos (sin repetir). Un enlace a un perfil o a la página no cuenta. */
export const extractSocialLinks = (
  texts: (string | null | undefined)[],
): SocialLink[] => {
  const found = new Map<string, SocialLink>();
  for (const text of texts) {
    const urls =
      String(text ?? '').match(
        /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:facebook\.com|fb\.com|fb\.watch|fb\.me|instagram\.com|tiktok\.com)\/[^\s<>"]+/gi,
      ) ?? [];
    for (const raw of urls) {
      const clean = raw.replace(/[).,;!?\]]+$/, '');
      const url = unwrapUrl(
        /^https?:/i.test(clean)
          ? clean.replace(/^http:/i, 'https:')
          : `https://${clean}`,
      );
      const platform = socialPlatformOf(url);
      if (platform && (isShortLink(url) || postKeys(url).size))
        found.set(url, { platform, url });
    }
  }
  return [...found.values()];
};
