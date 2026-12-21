import React, { useEffect, useRef, useState, useCallback, useMemo, lazy, Suspense } from 'react';
import { playbackUrl } from '../utils/playableChannels.ts';
import { sourceChain, nextSource } from '../utils/failover.ts';
import { isNativeApp } from '../lib/nativeAuth.ts';
import Hls from 'hls.js';
import { Maximize2, Minimize2, RefreshCw, Captions } from 'lucide-react';
import { AlphaLogoAnimated } from './AlphaLogoAnimated.tsx';
import type { PlayerProps } from '../types-exports.ts';
import { logger } from '../utils/logger.ts';
import { ErrorMessages } from '../utils/errors.ts';
import { useAdMatrix } from '../hooks/useAdMatrix.ts';
import type { JSX } from 'react';
import { ProgramBar } from './NowPlaying.tsx';
import { useMediaRemote } from '../hooks/useMediaRemote.ts';

// Lazy load AdBanner component (non-critical)
const AdBanner = lazy(() => import('./AdBanner.tsx').then(m => ({ default: m.AdBanner })));

interface SubtitleOption { index: number; label: string; lang: string }

const SUBTITLE_PREF_KEY = 'iptv-subtitle-lang';

function readSubtitlePref(): string {
  try { return localStorage.getItem(SUBTITLE_PREF_KEY) ?? ''; } catch { return ''; }
}
function writeSubtitlePref(lang: string): void {
  try { localStorage.setItem(SUBTITLE_PREF_KEY, lang); } catch { /* mode privé */ }
}

export const Player: React.FC<PlayerProps> = ({ url, backups, channelName, remoteActive = true, onError }): JSX.Element => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // Télécommande : touches lecture/pause du direct (la liste de chaînes gère chaîne +/-).
  useMediaRemote(() => videoRef.current, { enabled: remoteActive });
  const hlsRef = useRef<Hls | null>(null);
  // onError est lu via une ref : une fonction recréée à chaque rendu du parent
  // ne doit pas relancer la lecture (l'effet HLS ne dépend que de `url`).
  const onErrorRef = useRef(onError);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  // Basculement : si l'adresse en cours échoue, on essaie la suivante (adresses de secours) avant d'afficher l'erreur.
  const backupsKey = (backups ?? []).join('\n');
  const chain = useMemo(() => sourceChain(url, backupsKey ? backupsKey.split('\n') : []), [url, backupsKey]);
  const [attempt, setAttempt] = useState({ forUrl: url, index: 0 });
  const attemptIndex = attempt.forUrl === url ? attempt.index : 0;
  const currentSource = chain[attemptIndex] ?? url;
  const failoverRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    failoverRef.current = (): boolean => {
      const next = nextSource(chain, attemptIndex);
      if (next === null) return false;
      logger.warn('Flux indisponible — bascule sur l’adresse de secours', { from: chain[attemptIndex], to: chain[next] });
      setAttempt({ forUrl: url, index: next });
      return true;
    };
  }, [chain, attemptIndex, url]);
  const [isLoading, setIsLoading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [recovering, setRecovering] = useState(false);
  // Sous-titres : pistes WebVTT / CEA-608 déclarées par le flux HLS (-1 = désactivés).
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleOption[]>([]);
  const [subtitleIndex, setSubtitleIndex] = useState(-1);
  const [subtitleMenu, setSubtitleMenu] = useState(false);

  // Smart-Stream Ad Matrix
  const { currentAd, nextAd } = useAdMatrix();
  const [showAd, setShowAd] = useState(false);
  const adTimerRef = useRef<number | null>(null);

  useEffect((): (() => void) => {
    const onFsChange = (): void => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Bandeau pub : apparaît 5 s après le début du flux, puis une nouvelle campagne revient
  // toutes les ~40 s (2 min si l'utilisateur l'a fermé).
  const hasAd = !!currentAd;
  useEffect(() => {
    if (!url || !hasAd) return undefined;
    const timer = window.setTimeout(() => setShowAd(true), 5000);
    return () => {
      window.clearTimeout(timer);
      if (adTimerRef.current !== null) window.clearTimeout(adTimerRef.current);
    };
  }, [url, hasAd]);

  const handleAdDone = useCallback((reason: 'timeout' | 'closed'): void => {
    setShowAd(false);
    nextAd();
    if (adTimerRef.current !== null) window.clearTimeout(adTimerRef.current);
    adTimerRef.current = window.setTimeout(() => setShowAd(true), reason === 'closed' ? 120_000 : 40_000);
  }, [nextAd]);

  const toggleFullscreen = useCallback((): void => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch((err) => {
        logger.warn('Fullscreen request failed', { error: String(err) });
      });
    } else {
      document.exitFullscreen().catch((err) => {
        logger.warn('Exit fullscreen failed', { error: String(err) });
      });
    }
  }, []);

  useEffect((): (() => void) => {
    const video = videoRef.current;
    if (!video || !currentSource) return (): void => {};

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setIsLoading(true);
    setRecovering(false);

    // Minuteur d'erreur réseau : annulé dès que la lecture reprend, pour ne pas
    // afficher (ni marquer « morte ») une chaîne qui s'est rétablie.
    let errorTimer: ReturnType<typeof setTimeout> | null = null;
    const clearErrorTimer = (): void => {
      if (errorTimer) { clearTimeout(errorTimer); errorTimer = null; }
    };

    const handleWaiting = (): void => setIsLoading(true);
    const handlePlaying = (): void => { clearErrorTimer(); setIsLoading(false); setRecovering(false); };
    const handleCanPlay = (): void => setIsLoading(false);
    const handleVideoError = (): void => setIsLoading(false);

    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('error', handleVideoError);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
      });

      hls.loadSource(playbackUrl(currentSource, isNativeApp()));
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (): void => {
        video.play().catch((err) => {
          logger.warn('Auto-play prevented', { error: String(err) });
        });
      });

      // Sous-titres : on liste les pistes du flux et on réactive la langue
      // choisie la dernière fois (préférence mémorisée, vide = désactivés).
      hls.subtitleDisplay = false;
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data): void => {
        const options = data.subtitleTracks.map((t, i): SubtitleOption => ({
          index: i,
          lang: t.lang ?? '',
          label: t.name || t.lang || `Piste ${i + 1}`,
        }));
        setSubtitleTracks(options);
        const pref = readSubtitlePref();
        const match = pref ? options.find((o) => o.lang === pref) : undefined;
        if (match) {
          hls.subtitleTrack = match.index;
          hls.subtitleDisplay = true;
          setSubtitleIndex(match.index);
        } else {
          setSubtitleIndex(-1);
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data): void => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              setRecovering(true);
              setIsLoading(true);
              hls.startLoad();
              logger.warn('HLS Network error — retrying', { details: data.details });
              // Only surface the error after recovery attempts have clearly failed
              clearErrorTimer();
              errorTimer = setTimeout(() => {
                errorTimer = null;
                setRecovering(false);
                if (failoverRef.current()) return;
                setIsLoading(false);
                onErrorRef.current?.(ErrorMessages.STREAM_UNAVAILABLE);
              }, 5000);
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hls.recoverMediaError();
              logger.warn('HLS Media error — recovering');
              break;
            default:
              hls.destroy();
              if (failoverRef.current()) break;
              setIsLoading(false);
              onErrorRef.current?.(ErrorMessages.STREAM_ERROR);
              logger.error('HLS Fatal error', undefined, { type: data.type, details: data.details });
              break;
          }
        }
      });

      hlsRef.current = hls;
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      const onMetadata = (): void => {
        video.play().catch((err) => {
          logger.warn('Native HLS play failed', { error: String(err) });
        });
      };
      video.src = playbackUrl(currentSource, isNativeApp());
      video.addEventListener('loadedmetadata', onMetadata);

      return (): void => {
        clearErrorTimer();
        video.removeEventListener('waiting', handleWaiting);
        video.removeEventListener('playing', handlePlaying);
        video.removeEventListener('canplay', handleCanPlay);
        video.removeEventListener('error', handleVideoError);
        video.removeEventListener('loadedmetadata', onMetadata);
      };
    } else {
      onErrorRef.current?.(ErrorMessages.HLS_NOT_SUPPORTED);
      logger.error('HLS not supported');
      setIsLoading(false);
    }

    return (): void => {
      clearErrorTimer();
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('error', handleVideoError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [currentSource]);

  const chooseSubtitle = (index: number): void => {
    const hls = hlsRef.current;
    if (!hls) return;
    if (index < 0) {
      hls.subtitleDisplay = false;
      writeSubtitlePref('');
    } else {
      hls.subtitleTrack = index;
      hls.subtitleDisplay = true;
      writeSubtitlePref(subtitleTracks.find((t) => t.index === index)?.lang ?? '');
    }
    setSubtitleIndex(index);
    setSubtitleMenu(false);
  };

  if (!url) {
    return (
      <div className="empty-main">
        <div className="empty-main-icon">
          <AlphaLogoAnimated size={64} />
        </div>
        <h2>Aucune chaîne sélectionnée</h2>
        <p>Choisissez une chaîne dans la liste pour démarrer la lecture en direct.</p>
        <div className="empty-hint">
          <span>💡</span>
          <span>Ajoutez des chaînes en favoris avec ★</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', width: '100%', height: '100%', background: '#000' }}
    >
      <video
        ref={videoRef}
        controls
        autoPlay
        playsInline
        style={{ width: '100%', height: '100%', display: 'block' }}
      />

      {channelName && <ProgramBar name={channelName} />}

      {isLoading && (
        <div className="loading-overlay">
          <div className="spinner" />
          <div className="loading-text">
            {recovering ? 'Reconnexion en cours…' : 'Chargement du flux…'}
          </div>
        </div>
      )}

      <button
        className="fullscreen-btn"
        onClick={toggleFullscreen}
        title="Plein écran"
        aria-label="Basculer le mode plein écran"
      >
        {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>

      {subtitleTracks.length > 0 && (
        <div className="subtitle-ctl">
          <button
            className={`subtitle-btn${subtitleIndex >= 0 ? ' is-on' : ''}`}
            onClick={() => setSubtitleMenu((v) => !v)}
            title="Sous-titres"
            aria-label="Sous-titres"
            aria-haspopup="menu"
            aria-expanded={subtitleMenu}
          >
            <Captions size={16} />
          </button>
          {subtitleMenu && (
            <ul className="subtitle-menu" role="menu">
              <li role="none">
                <button role="menuitemradio" aria-checked={subtitleIndex < 0} onClick={() => chooseSubtitle(-1)}>
                  Désactivés
                </button>
              </li>
              {subtitleTracks.map((t) => (
                <li key={t.index} role="none">
                  <button role="menuitemradio" aria-checked={subtitleIndex === t.index} onClick={() => chooseSubtitle(t.index)}>
                    {t.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {recovering && (
        <div className="reconnect-badge">
          <RefreshCw size={12} className="spin-icon" />
          Reconnexion…
        </div>
      )}

      {/* Smart-Stream Ad Matrix — Affichage de la bannière publicitaire */}
      {showAd && currentAd && (
        <Suspense fallback={null}>
          <AdBanner key={currentAd.id} campaign={currentAd} onDone={handleAdDone} />
        </Suspense>
      )}
    </div>
  );
};
