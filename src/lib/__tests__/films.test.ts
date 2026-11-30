import { describe, it, expect } from 'vitest';
import { parseFilms } from '../films';

const ok = {
  id: 'a', title: 'Film', year: 1922, director: 'X', genre: 'Drame', synopsis: 'Résumé', licence: 'Domaine public',
  credit: 'Domaine public', runtimeMin: 90,
  videoUrl: 'https://archive.org/download/a/a.mp4', poster: 'https://archive.org/services/img/a', pageUrl: 'https://archive.org/details/a',
};

describe('parseFilms', () => {
  it('garde une fiche complète', () => {
    expect(parseFilms({ films: [ok] })).toHaveLength(1);
  });
  it('rejette une vidéo hors archive.org ou en HTTP', () => {
    expect(parseFilms({ films: [{ ...ok, videoUrl: 'https://exemple.com/a.mp4' }] })).toHaveLength(0);
    expect(parseFilms({ films: [{ ...ok, videoUrl: 'http://archive.org/a.mp4' }] })).toHaveLength(0);
    expect(parseFilms({ films: [{ ...ok, videoUrl: 'https://archive.org.evil.com/a.mp4' }] })).toHaveLength(0);
  });
  it('accepte une affiche TMDB (CDN d’images) et garde la vignette de repli, mais pas un autre hôte', () => {
    const tmdb = 'https://image.tmdb.org/t/p/w342/abc.jpg';
    const fallback = 'https://archive.org/services/img/a';
    const [f] = parseFilms({ films: [{ ...ok, poster: tmdb, posterFallback: fallback }] });
    expect(f?.poster).toBe(tmdb);
    expect(f?.posterFallback).toBe(fallback);
    expect(parseFilms({ films: [{ ...ok, poster: 'https://exemple.com/a.jpg' }] })).toHaveLength(0);
    expect(parseFilms({ films: [{ ...ok, poster: 'http://image.tmdb.org/t/p/w342/abc.jpg' }] })).toHaveLength(0);
    expect(parseFilms({ films: [{ ...ok, posterFallback: 'https://exemple.com/x.jpg' }] })[0]?.posterFallback).toBeUndefined();
  });
  it('conserve la source de l’affiche (tmdb ou archive) et ignore une valeur inconnue', () => {
    expect(parseFilms({ films: [{ ...ok, posterSource: 'archive' }] })[0]?.posterSource).toBe('archive');
    expect(parseFilms({ films: [{ ...ok, posterSource: 'tmdb' }] })[0]?.posterSource).toBe('tmdb');
    expect(parseFilms({ films: [{ ...ok, posterSource: 'autre' }] })[0]?.posterSource).toBeUndefined();
  });
  it('rejette une fiche sans licence ni crédit, et les doublons', () => {
    expect(parseFilms({ films: [{ ...ok, licence: '' }] })).toHaveLength(0);
    expect(parseFilms({ films: [{ ...ok, credit: undefined }] })).toHaveLength(0);
    expect(parseFilms({ films: [ok, ok] })).toHaveLength(1);
  });
  it('supporte une entrée invalide', () => {
    expect(parseFilms(null)).toEqual([]);
    expect(parseFilms({ films: 'x' })).toEqual([]);
  });
});
