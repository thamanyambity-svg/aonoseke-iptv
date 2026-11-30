import { useMemo, useRef, useState } from 'react';
import type { CSSProperties, JSX } from 'react';
import { ChevronLeft, ChevronRight, Play, Search, X } from 'lucide-react';
import type { Film } from '../lib/films.ts';
import { NO_FILTERS, filterFilms, hasActiveFilters, listGenres } from '../utils/filmFilters.ts';
import type { FilmFilters, LicenceGroup } from '../utils/filmFilters.ts';

export const FILMS_ID = 'films';

/** Teinte stable par film (fond de la carte-titre). */
function hueOf(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % 360;
}

const LICENCES: ReadonlyArray<{ id: LicenceGroup; label: string }> = [
  { id: 'public-domain', label: 'Domaine public' },
  { id: 'cc', label: 'Creative Commons' },
];

/** Films libres de droits et du domaine public (hébergés par Internet Archive), avec recherche et filtres. */
export function FilmsRow({ films, onPlay }: { films: Film[]; onPlay: (f: Film) => void }): JSX.Element {
  const scroller = useRef<HTMLDivElement>(null);
  const [filters, setFilters] = useState<FilmFilters>(NO_FILTERS);
  const genres = useMemo(() => listGenres(films), [films]);
  const shown = useMemo(() => filterFilms(films, filters), [films, filters]);
  const active = hasActiveFilters(filters);

  const scroll = (dir: -1 | 1): void => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };
  const patch = (p: Partial<FilmFilters>): void => {
    setFilters((f) => ({ ...f, ...p }));
    if (scroller.current) scroller.current.scrollLeft = 0; // revenir au début de la liste filtrée
  };

  return (
    <section className="bh-row" id={`bh-row-${FILMS_ID}`} aria-label="Films libres">
      <h3 className="bh-row-title">
        Films libres
        <span className="bh-row-count">
          {active ? `${shown.length} sur ${films.length}` : `${films.length} · à la demande, gratuits et légaux`}
        </span>
      </h3>

      <div className="bh-films-filters" role="group" aria-label="Rechercher et filtrer les films">
        <label className="bh-films-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => patch({ query: e.target.value })}
            placeholder="Titre, réalisateur, année…"
            aria-label="Rechercher un film"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
          />
        </label>
        {genres.map((g) => (
          <button key={g} type="button" className={`bh-fchip${filters.genre === g ? ' is-active' : ''}`}
            aria-pressed={filters.genre === g} onClick={() => patch({ genre: filters.genre === g ? null : g })}>
            {g}
          </button>
        ))}
        <span className="bh-fsep" aria-hidden="true" />
        {LICENCES.map((l) => (
          <button key={l.id} type="button" className={`bh-fchip${filters.licence === l.id ? ' is-active' : ''}`}
            aria-pressed={filters.licence === l.id} onClick={() => patch({ licence: filters.licence === l.id ? null : l.id })}>
            {l.label}
          </button>
        ))}
        {active && (
          <button type="button" className="bh-fchip bh-fchip-reset" onClick={() => patch(NO_FILTERS)}>
            <X size={14} aria-hidden="true" /> Effacer
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="bh-films-empty" role="status">
          Aucun film ne correspond à votre recherche.{' '}
          <button type="button" className="bh-films-empty-btn" onClick={() => patch(NO_FILTERS)}>Tout afficher</button>
        </p>
      ) : (
        <div className="bh-row-wrap">
          <button type="button" className="bh-arrow bh-arrow-left" onClick={() => scroll(-1)} aria-label="Films libres : précédent">
            <ChevronLeft size={26} />
          </button>
          <div className="bh-scroller" ref={scroller}>
            {shown.map((f) => (
              <button key={f.id} type="button" className="bh-card bh-card-poster bh-card-film" onClick={() => onPlay(f)} aria-label={`Regarder ${f.title} (${f.year})`}>
                <span className="bh-card-frame">
                  {f.posterSource === 'archive' ? (
                    <span className="bh-film-titlecard" style={{ '--tc-hue': hueOf(f.title) } as CSSProperties} aria-hidden="true">
                      <span className="bh-tc-title">{f.title}</span>
                      <span className="bh-tc-meta">{f.director} · {f.year}</span>
                    </span>
                  ) : (
                    <img className="bh-poster-img" src={f.poster} alt="" loading="lazy" decoding="async"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (f.posterFallback && img.src !== f.posterFallback) img.src = f.posterFallback;
                        else img.style.visibility = 'hidden';
                      }} />
                  )}
                  <span className="bh-pill-q bh-pill-kind">{f.licence}</span>
                  <span className="bh-card-play" aria-hidden="true"><Play size={22} fill="currentColor" /></span>
                </span>
                <span className="bh-card-name">{f.title}</span>
                <span className="bh-card-sub">{f.year} · {f.genre.split(' · ')[0]}</span>
              </button>
            ))}
          </div>
          <button type="button" className="bh-arrow bh-arrow-right" onClick={() => scroll(1)} aria-label="Films libres : suivant">
            <ChevronRight size={26} />
          </button>
        </div>
      )}
    </section>
  );
}
