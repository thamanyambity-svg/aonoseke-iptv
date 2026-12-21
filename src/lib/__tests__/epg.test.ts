import { describe, it, expect } from 'vitest';
import { parseEpg, nowAndNext, upcomingProgrammes, minutesLeft, formatRemaining } from '../epg';
import type { Programme } from '../epg';

const P = (a: number, b: number, t: string): Programme => [a, b, t];
const list = [P(100, 200, 'Journal'), P(200, 300, 'Météo'), P(400, 500, 'Film')];

describe('parseEpg', () => {
  it('garde les programmes valides, triés, et ignore les entrées mal formées', () => {
    const d = parseEpg({ generatedAt: 'x', channels: { A: [[200, 300, 'b'], [100, 200, 'a'], [5, 1, 'fin avant début'], ['x', 2, 'c'], [1, 2, '']], B: 'non' } });
    expect(d?.channels.A).toEqual([[100, 200, 'a'], [200, 300, 'b']]);
    expect(d?.channels.B).toBeUndefined();
  });
  it('refuse un fichier invalide', () => {
    expect(parseEpg(null)).toBeNull();
    expect(parseEpg({ channels: {} })).toBeNull();
    expect(parseEpg({ generatedAt: 'x', channels: 3 })).toBeNull();
  });
});

describe('nowAndNext', () => {
  it('trouve le programme en cours, le suivant et l’avancement', () => {
    const r = nowAndNext(list, 150);
    expect(r.current?.[2]).toBe('Journal');
    expect(r.next?.[2]).toBe('Météo');
    expect(r.progress).toBeCloseTo(0.5);
  });
  it('annonce seulement le suivant dans un trou du guide', () => {
    const r = nowAndNext(list, 350);
    expect(r.current).toBeNull();
    expect(r.next?.[2]).toBe('Film');
  });
  it('ne renvoie rien sans guide ou après le dernier programme', () => {
    expect(nowAndNext(undefined, 1).current).toBeNull();
    expect(nowAndNext(list, 9999)).toEqual({ current: null, next: null, progress: 0 });
  });
});

describe('affichage', () => {
  it('liste les prochains programmes, le programme en cours compris', () => {
    expect(upcomingProgrammes(list, 150, 2).map((p) => p[2])).toEqual(['Journal', 'Météo']);
  });
  it('formate le temps restant', () => {
    expect(minutesLeft(P(0, 600, 'x'), 0)).toBe(10);
    expect(formatRemaining(12)).toBe('12 min');
    expect(formatRemaining(65)).toBe('1 h 05');
  });
});
