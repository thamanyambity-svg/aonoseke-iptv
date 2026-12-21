import { useEffect, useRef } from 'react';
import type { JSX } from 'react';
import { X } from 'lucide-react';
import type { Film } from '../lib/films.ts';
import { useMediaRemote } from '../hooks/useMediaRemote.ts';
import './FilmPlayer.css';

interface FilmPlayerProps {
  film: Film;
  onClose: () => void;
}

/** Lecteur de film en plein écran : vidéo hébergée par Internet Archive, fiche, licence et crédit. */
export function FilmPlayer({ film, onClose }: FilmPlayerProps): JSX.Element {
  const closeRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // Télécommande : lecture/pause, ±10 s (touches avance/retour rapide, flèches gauche/droite), OK = pause.
  useMediaRemote(() => videoRef.current, { seek: true, arrowsSeek: true, enterToggles: true });

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return (
    <div className="film-player" role="dialog" aria-modal="true" aria-label={film.title} data-no-swipe>
      <div className="film-player-bar">
        <button ref={closeRef} type="button" className="film-player-close" onClick={onClose} aria-label="Fermer le film">
          <X size={22} aria-hidden="true" />
        </button>
        <span className="film-player-title">{film.title}</span>
      </div>
      <video
        ref={videoRef}
        className="film-player-video"
        src={film.videoUrl}
        poster={film.poster}
        controls
        autoPlay
        playsInline
        preload="metadata"
        controlsList="nodownload"
      />
      <div className="film-player-info">
        <h2>{film.title} <span>({film.year})</span></h2>
        <p className="film-player-meta">
          {film.genre} · {film.director}{film.runtimeMin ? ` · ${film.runtimeMin} min` : ''}
        </p>
        <p>{film.synopsis}</p>
        <p className="film-player-legal">
          {film.credit} — Licence : {film.licence}. Vidéo hébergée par{' '}
          <a href={film.pageUrl} target="_blank" rel="noopener noreferrer">Internet Archive</a>.
        </p>
      </div>
    </div>
  );
}
