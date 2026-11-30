import type { Film } from '../lib/films.ts';

export type LicenceGroup = 'public-domain' | 'cc';

export interface FilmFilters {
  /** Texte libre : titre, réalisateur, genre, année, licence (accents et casse ignorés). */
  query: string;
  /** Un genre exact (ex. « Muet »), ou null pour tous. */
  genre: string | null;
  /** Domaine public ou Creative Commons, ou null pour tous. */
  licence: LicenceGroup | null;
}

export const NO_FILTERS: FilmFilters = { query: '', genre: null, licence: null };

/** Minuscules, sans accents, sans ponctuation : « Éléphants Dream » et « elephants dream » se valent. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** « Horreur · Muet » → ['Horreur', 'Muet']. */
export function genreTags(film: Film): string[] {
  return film.genre.split('·').map((g) => g.trim()).filter(Boolean);
}

export function licenceGroup(film: Film): LicenceGroup {
  return /^cc/i.test(film.licence.trim()) ? 'cc' : 'public-domain';
}

/** Genres présents dans le catalogue, du plus fréquent au plus rare (puis ordre alphabétique). */
export function listGenres(films: readonly Film[]): string[] {
  const count = new Map<string, number>();
  for (const f of films) for (const g of genreTags(f)) count.set(g, (count.get(g) ?? 0) + 1);
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
    .map(([g]) => g);
}

export function hasActiveFilters(f: FilmFilters): boolean {
  return f.query.trim() !== '' || f.genre !== null || f.licence !== null;
}

export function filterFilms(films: readonly Film[], f: FilmFilters): Film[] {
  const words = normalize(f.query).split(' ').filter(Boolean);
  return films.filter((film) => {
    if (f.genre !== null && !genreTags(film).includes(f.genre)) return false;
    if (f.licence !== null && licenceGroup(film) !== f.licence) return false;
    if (words.length === 0) return true;
    const haystack = normalize(`${film.title} ${film.director} ${film.genre} ${film.year} ${film.licence}`);
    return words.every((w) => haystack.includes(w));
  });
}
