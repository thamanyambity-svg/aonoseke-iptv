/**
 * Chargement de la playlist.
 *
 * Sur le web, la playlist est celle du site lui-même (mise à jour toutes les 6 h par la vérification automatique).
 * Dans l'application Android, la page est servie depuis l'APK : sa playlist resterait figée à la date de construction
 * et garderait des chaînes mortes. On lit donc d'abord la playlist publiée, puis, hors ligne ou en cas d'échec,
 * celle qui est embarquée.
 *
 * @module playlistSource
 */

/** Délai laissé à la playlist publiée avant de se rabattre sur celle de l'APK (ms). */
export const REMOTE_PLAYLIST_TIMEOUT_MS = 6000;

/** Adresses à essayer, dans l'ordre. */
export function playlistSources(configured: string, native: boolean, siteUrl: string): string[] {
  if (!native || /^https?:\/\//i.test(configured)) return [configured];
  return [`${siteUrl.replace(/\/$/, '')}${configured}`, configured];
}

/** Lit la première adresse qui répond ; seule la dernière (celle de l'APK) n'a pas de délai. */
export async function fetchPlaylistJson(urls: readonly string[], signal: AbortSignal): Promise<unknown> {
  let lastError: unknown = new Error('Aucune source de playlist');
  for (const [i, url] of urls.entries()) {
    const last = i === urls.length - 1;
    const timer = new AbortController();
    const onAbort = (): void => timer.abort();
    signal.addEventListener('abort', onAbort);
    const timeout = last ? null : setTimeout(() => timer.abort(), REMOTE_PLAYLIST_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: timer.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      return (await res.json()) as unknown;
    } catch (err) {
      if (signal.aborted) throw err;
      lastError = err;
    } finally {
      if (timeout) clearTimeout(timeout);
      signal.removeEventListener('abort', onAbort);
    }
  }
  throw lastError;
}
