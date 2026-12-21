import { useEffect, useRef } from 'react';
import { mediaKeyAction } from '../utils/spatialNav.ts';

export interface MediaRemoteOptions {
  /** false : le lecteur n'est pas au premier plan (film ouvert, profil…), il ignore la télécommande. Défaut : true. */
  enabled?: boolean;
  /** Avance/retour rapide (±10 s) : pour les films, pas pour le direct. */
  seek?: boolean;
  /** Gauche/droite font aussi avancer/reculer quand aucun bouton n'a le focus (films). */
  arrowsSeek?: boolean;
  /** OK/Entrée met en pause quand aucun bouton n'a le focus (films). */
  enterToggles?: boolean;
}

const SEEK_SECONDS = 10;
const isField = (t: EventTarget | null): boolean => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
const isButtonLike = (t: EventTarget | null): boolean => t instanceof HTMLElement && Boolean(t.closest('button, a, [role="option"], [role="menuitemradio"]'));

/** Touches de lecture de la télécommande (lecture, pause, avance/retour rapide, OK, flèches) sur une vidéo. */
export function useMediaRemote(getVideo: () => HTMLVideoElement | null | undefined, options: MediaRemoteOptions = {}): void {
  const getRef = useRef(getVideo);
  const optRef = useRef(options);
  useEffect(() => { getRef.current = getVideo; optRef.current = options; });

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isField(e.target)) return;
      if (optRef.current.enabled === false) return;
      const v = getRef.current();
      if (!v) return;
      const opt = optRef.current;
      const toggle = (): void => { if (v.paused) void v.play().catch(() => { /* lecture refusée */ }); else v.pause(); };
      const seek = (d: number): void => { v.currentTime = Math.max(0, Math.min(Number.isFinite(v.duration) ? v.duration : Infinity, v.currentTime + d)); };

      const action = mediaKeyAction(e);
      if (action === 'toggle') { toggle(); e.preventDefault(); return; }
      if (action === 'play') { void v.play().catch(() => { /* lecture refusée */ }); e.preventDefault(); return; }
      if (action === 'pause') { v.pause(); e.preventDefault(); return; }
      if (opt.seek && action === 'seekBack') { seek(-SEEK_SECONDS); e.preventDefault(); return; }
      if (opt.seek && action === 'seekForward') { seek(SEEK_SECONDS); e.preventDefault(); return; }

      if (isButtonLike(e.target)) return;
      if (opt.enterToggles && (e.key === 'Enter' || e.keyCode === 13)) { toggle(); e.preventDefault(); return; }
      if (opt.arrowsSeek && (e.key === 'ArrowLeft' || e.keyCode === 37)) { seek(-SEEK_SECONDS); e.preventDefault(); return; }
      if (opt.arrowsSeek && (e.key === 'ArrowRight' || e.keyCode === 39)) { seek(SEEK_SECONDS); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); };
  }, []);
}
