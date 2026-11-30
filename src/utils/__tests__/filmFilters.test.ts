import { describe, it, expect } from 'vitest';
import { NO_FILTERS, filterFilms, genreTags, hasActiveFilters, licenceGroup, listGenres, normalize } from '../filmFilters';
import type { Film } from '../../lib/films';

const mk = (id: string, title: string, year: number, director: string, genre: string, licence: string): Film => ({
  id, title, year, director, genre, licence, synopsis: 's', credit: 'c',
  videoUrl: 'https://archive.org/download/a/a.mp4', poster: 'https://archive.org/services/img/a', pageUrl: 'https://archive.org/details/a',
});

const films = [
  mk('1', 'Nosferatu', 1922, 'F. W. Murnau', 'Horreur · Muet', 'Domaine public'),
  mk('2', 'Elephants Dream', 2006, 'Bassam Kurdali', 'Animation', 'CC BY 3.0'),
  mk('3', "L'Homme à la caméra", 1929, 'Dziga Vertov', 'Documentaire · Muet', 'Domaine public'),
  mk('4', 'Sita Sings the Blues', 2008, 'Nina Paley', 'Animation', 'CC0'),
  mk('5', 'Valkaama', 2010, 'Tim Baumann', 'Drame', 'CC BY-SA 4.0'),
];

describe('normalize', () => {
  it('ignore casse, accents et ponctuation', () => {
    expect(normalize("L'Homme à la caméra !")).toBe('l homme a la camera');
    expect(normalize('ÉLÉPHANTS')).toBe('elephants');
  });
});

describe('genres et licences', () => {
  it('découpe les genres composés', () => {
    expect(genreTags(films[0] as Film)).toEqual(['Horreur', 'Muet']);
  });
  it('range les licences en deux familles', () => {
    expect(films.map(licenceGroup)).toEqual(['public-domain', 'cc', 'public-domain', 'cc', 'cc']);
  });
  it('liste les genres du plus fréquent au plus rare', () => {
    const g = listGenres(films);
    expect(g.slice(0, 2).sort()).toEqual(['Animation', 'Muet']);
    expect(g).toContain('Drame');
    expect(new Set(g).size).toBe(g.length);
  });
});

describe('filterFilms', () => {
  it('sans filtre : tout', () => {
    expect(filterFilms(films, NO_FILTERS)).toHaveLength(5);
    expect(hasActiveFilters(NO_FILTERS)).toBe(false);
  });
  it('recherche sans accents, par titre, réalisateur ou année', () => {
    expect(filterFilms(films, { ...NO_FILTERS, query: 'homme camera' }).map((f) => f.id)).toEqual(['3']);
    expect(filterFilms(films, { ...NO_FILTERS, query: 'murnau' }).map((f) => f.id)).toEqual(['1']);
    expect(filterFilms(films, { ...NO_FILTERS, query: '2010' }).map((f) => f.id)).toEqual(['5']);
    expect(filterFilms(films, { ...NO_FILTERS, query: 'ELEPHANTS' }).map((f) => f.id)).toEqual(['2']);
  });
  it('tous les mots doivent correspondre', () => {
    expect(filterFilms(films, { ...NO_FILTERS, query: 'sita paley' })).toHaveLength(1);
    expect(filterFilms(films, { ...NO_FILTERS, query: 'sita murnau' })).toHaveLength(0);
  });
  it('filtre par genre exact et par licence, et combine', () => {
    expect(filterFilms(films, { ...NO_FILTERS, genre: 'Muet' }).map((f) => f.id)).toEqual(['1', '3']);
    expect(filterFilms(films, { ...NO_FILTERS, licence: 'cc' }).map((f) => f.id)).toEqual(['2', '4', '5']);
    expect(filterFilms(films, { query: '', genre: 'Animation', licence: 'public-domain' })).toHaveLength(0);
    expect(hasActiveFilters({ ...NO_FILTERS, genre: 'Muet' })).toBe(true);
  });
});
