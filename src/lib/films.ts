/**
 * Catalogue de films légaux : films libres (licence Creative Commons) et films du domaine public.
 * Les vidéos restent hébergées par Internet Archive ; le catalogue (public/films.json) ne contient que des liens
 * et des fiches. Régénéré par `node scripts/build-films.mjs` à partir de data/films.curated.json.
 *
 * @module films
 */

export interface Film {
  id: string;
  title: string;
  year: number;
  director: string;
  genre: string;
  synopsis: string;
  /** « Domaine public », « CC BY 3.0 »… */
  licence: string;
  /** Mention de crédit à afficher (obligatoire pour les licences CC BY). */
  credit: string;
  runtimeMin?: number | undefined;
  videoUrl: string;
  poster: string;
  /** Vignette d'Internet Archive, utilisée si l'affiche ne se charge pas. */
  posterFallback?: string | undefined;
  /** « tmdb » : vraie affiche ; « archive » : seulement une capture d'Internet Archive (on affiche alors une carte-titre). */
  posterSource?: 'tmdb' | 'archive' | undefined;
  pageUrl: string;
}

const isHttpsOn = (v: unknown, hosts: readonly string[]): v is string => {
  if (typeof v !== 'string') return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
};

const isArchiveUrl = (v: unknown): v is string => isHttpsOn(v, ['archive.org']);
/** Affiches : Internet Archive, ou le CDN d'images de TMDB (affichage uniquement, aucun appel d'API). */
const isPosterUrl = (v: unknown): v is string => isHttpsOn(v, ['archive.org', 'image.tmdb.org']);

const str = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** Ne garde que les fiches complètes dont les liens pointent vers archive.org en HTTPS ; le reste est ignoré. */
export function parseFilms(raw: unknown): Film[] {
  const list = (raw as { films?: unknown } | null)?.films;
  if (!Array.isArray(list)) return [];
  const out: Film[] = [];
  const seen = new Set<string>();
  for (const f of list as Array<Record<string, unknown>>) {
    if (!f || typeof f !== 'object') continue;
    const { id, title, director, genre, synopsis, licence, credit, videoUrl, poster, posterFallback, posterSource, pageUrl, year, runtimeMin } = f;
    if (!str(id) || !str(title) || !str(director) || !str(genre) || !str(synopsis) || !str(licence) || !str(credit)) continue;
    if (typeof year !== 'number' || !isArchiveUrl(videoUrl) || !isPosterUrl(poster) || !isArchiveUrl(pageUrl)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id, title, year, director, genre, synopsis, licence, credit, videoUrl, poster, pageUrl,
      posterFallback: isArchiveUrl(posterFallback) ? posterFallback : undefined,
      posterSource: posterSource === 'tmdb' || posterSource === 'archive' ? posterSource : undefined,
      runtimeMin: typeof runtimeMin === 'number' ? runtimeMin : undefined,
    });
  }
  return out;
}

let cache: Promise<Film[]> | null = null;

/** Charge le catalogue une seule fois ; en cas d'échec, une liste vide (la rangée n'apparaît simplement pas). */
export function fetchFilms(): Promise<Film[]> {
  cache ??= fetch(`${import.meta.env.BASE_URL}films.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then(parseFilms)
    .catch(() => []);
  return cache;
}
