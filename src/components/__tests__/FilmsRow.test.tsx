import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { FilmsRow } from '../FilmsRow';
import type { Film } from '../../lib/films';

const mk = (id: string, title: string, year: number, director: string, genre: string, licence: string): Film => ({
  id, title, year, director, genre, licence, synopsis: 's', credit: 'c',
  videoUrl: 'https://archive.org/download/a/a.mp4', poster: 'https://archive.org/services/img/a', pageUrl: 'https://archive.org/details/a',
});
const films = [
  mk('1', 'Nosferatu', 1922, 'F. W. Murnau', 'Horreur · Muet', 'Domaine public'),
  mk('2', 'Elephants Dream', 2006, 'Bassam Kurdali', 'Animation', 'CC BY 3.0'),
  mk('3', 'Sita Sings the Blues', 2008, 'Nina Paley', 'Animation', 'CC0'),
];
const cards = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('.bh-scroller .bh-card'));

describe('FilmsRow : films sans affiche TMDB', () => {
  it('affiche une carte-titre (sans image) quand seule une capture d’Internet Archive existe', () => {
    const f: Film = { ...mk('9', 'La Grève', 1925, 'Sergueï Eisenstein', 'Historique · Muet', 'Domaine public'), posterSource: 'archive' };
    const g: Film = { ...mk('8', 'Nosferatu', 1922, 'F. W. Murnau', 'Horreur · Muet', 'Domaine public'), posterSource: 'tmdb' };
    render(<FilmsRow films={[f, g]} onPlay={() => {}} />);
    const cardsNow = Array.from(document.querySelectorAll<HTMLElement>('.bh-scroller .bh-card'));
    expect(cardsNow[0]?.querySelector('.bh-film-titlecard')?.textContent).toContain('La Grève');
    expect(cardsNow[0]?.querySelector('img')).toBeNull();
    expect(cardsNow[1]?.querySelector('img')).not.toBeNull();
  });
});

describe('FilmsRow : recherche et filtres', () => {
  it('affiche tous les films au départ', () => {
    render(<FilmsRow films={films} onPlay={() => {}} />);
    expect(cards()).toHaveLength(3);
    expect(screen.getByText(/3 · à la demande/)).toBeTruthy();
  });

  it('la recherche réduit la liste et indique « n sur total »', () => {
    render(<FilmsRow films={films} onPlay={() => {}} />);
    fireEvent.change(screen.getByLabelText('Rechercher un film'), { target: { value: 'elephant' } });
    expect(cards()).toHaveLength(1);
    expect(screen.getByText('1 sur 3')).toBeTruthy();
  });

  it('un genre se coche et se décoche', () => {
    render(<FilmsRow films={films} onPlay={() => {}} />);
    const chip = screen.getByRole('button', { name: 'Animation' });
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(cards()).toHaveLength(2);
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(cards()).toHaveLength(3);
  });

  it('combine genre et licence, puis efface tout', () => {
    render(<FilmsRow films={films} onPlay={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Animation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Domaine public' }));
    expect(screen.getByRole('status').textContent).toMatch(/Aucun film ne correspond/);
    fireEvent.click(screen.getByRole('button', { name: /Effacer/ }));
    expect(cards()).toHaveLength(3);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('« Tout afficher » rétablit la liste après une recherche sans résultat', () => {
    render(<FilmsRow films={films} onPlay={() => {}} />);
    fireEvent.change(screen.getByLabelText('Rechercher un film'), { target: { value: 'zzzz' } });
    const empty = screen.getByRole('status');
    fireEvent.click(within(empty).getByRole('button', { name: 'Tout afficher' }));
    expect(cards()).toHaveLength(3);
    expect(screen.getByLabelText<HTMLInputElement>('Rechercher un film').value).toBe('');
  });

  it('un clic sur une carte lance le film choisi parmi les résultats', () => {
    const onPlay = vi.fn();
    render(<FilmsRow films={films} onPlay={onPlay} />);
    fireEvent.change(screen.getByLabelText('Rechercher un film'), { target: { value: 'nosferatu' } });
    fireEvent.click(cards()[0] as HTMLElement);
    expect(onPlay).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
  });
});
