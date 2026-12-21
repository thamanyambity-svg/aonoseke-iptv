import './App.css';
import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useReducer,
  lazy,
  Suspense,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Tv,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Player } from './components/Player.tsx';
import { BrowseHome } from './components/BrowseHome.tsx';
import { IntroSplash, introAlreadySeen } from './components/IntroSplash.tsx';
import { PreRollAd } from './components/PreRollAd.tsx';
import { Directory } from './components/Directory.tsx';
import { Sidebar, countryFlag } from './components/Sidebar.tsx';
import { useDeadChannels } from './hooks/useDeadChannels.ts';
import { filterPlayable } from './utils/playableChannels.ts';
import { isNativeApp } from './lib/nativeAuth.ts';
import { fetchPlaylistJson, playlistSources } from './lib/playlistSource.ts';
import { epgKey } from './lib/epg.ts';
import { FilmPlayer } from './components/FilmPlayer.tsx';
import type { Film } from './lib/films.ts';
import { useBackNavigation } from './hooks/useBackNavigation.ts';
import type { BackAction } from './utils/backNav.ts';
import { useAds, trackAdEvent } from './hooks/useAds.ts';
import type { PrerollAd } from './hooks/useAds.ts';
import { trackEvent } from './hooks/useAnalytics.ts';
import type { Channel } from './types-exports.ts';
import { validatePlaylist, appConfig } from './types-exports.ts';
import { logger } from './utils/logger.ts';
import { ErrorMessages } from './utils/errors.ts';
import { sanitizeLogoUrl } from './utils/validation.ts';
import { usePlayerStore } from './stores/playerStore.ts';
import { useFavoritesStore } from './stores/favoritesStore.ts';
import { useAuthStore } from './stores/authStore.ts';
import type { JSX } from 'react';

const DOCKED_SIDEBAR_QUERY = '(min-width: 1100px)';

const Profile = lazy(() => import('./components/Profile.tsx'));

export { countryFlag } from './components/Sidebar.tsx';

function App(): JSX.Element {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useReducer((n: number) => n + 1, 0);

  const { activeChannel, activeTab, sidebarOpen, error, setActiveChannel, setActiveTab, setSidebarOpen, setError } = usePlayerStore();
  const { favorites } = useFavoritesStore();
  const { markDead } = useDeadChannels();
  const ads = useAds();
  const [prerollAd, setPrerollAd] = useState<PrerollAd | null>(null);
  const pendingChannel = useRef<Channel | null>(null);
  const selectCount = useRef(0);

  const [showProfile, setShowProfile] = useState(false);
  const [openFilm, setOpenFilm] = useState<Film | null>(null);
  const [showIntro, setShowIntro] = useState(() => !introAlreadySeen());

  useEffect(() => {
    const controller = new AbortController();
    const load = async (): Promise<void> => {
      try {
        setIsLoading(true);
        setLoadError(null);
        const sources = playlistSources(appConfig.playlistUrl, isNativeApp(), appConfig.publicSiteUrl);
        const data = await fetchPlaylistJson(sources, controller.signal);
        const validated = validatePlaylist(data).slice(0, appConfig.maxChannels);
        // Les flux http:// ne se lisent que dans l'application Android (contenu mixte bloqué sur le web).
        const sanitized = filterPlayable(
          validated.map((ch) => ({ ...ch, logo: sanitizeLogoUrl(ch.logo) })),
          isNativeApp(),
        );
        setChannels(sanitized);
        logger.info('Playlist loaded', { count: sanitized.length });
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        logger.error('Failed to load playlist', err as Error);
        setLoadError(ErrorMessages.PLAYLIST_LOAD_FAILED);
      } finally {
        setIsLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [retryCount]);

  const playChannel = useCallback((channel: Channel): void => {
    setActiveChannel(channel);
    setError(null);
    trackEvent('channel_view', channel.url, channel.group);
  }, [setActiveChannel, setError]);

  const handleSelectChannel = useCallback(
    (channel: Channel): void => {
      // Grand écran : la liste reste ouverte (zapping). Mobile/tablette : tiroir qui se referme.
      if (!window.matchMedia(DOCKED_SIDEBAR_QUERY).matches) setSidebarOpen(false);
      if (channel.url === activeChannel?.url) {
        playChannel(channel);
        return;
      }

      const pr = ads.preroll;
      const freq = pr.frequency > 0 ? pr.frequency : 1;
      const shouldShowAd =
        ads.enabled && pr.enabled && pr.items.length > 0 && selectCount.current % freq === 0;

      selectCount.current += 1;

      if (shouldShowAd) {
        const ad = pr.items[(selectCount.current - 1) % pr.items.length];
        pendingChannel.current = channel;
        setPrerollAd(ad ?? null);
      } else {
        playChannel(channel);
      }
    },
    [ads, activeChannel, playChannel, setSidebarOpen],
  );

  const handlePrerollComplete = useCallback((): void => {
    setPrerollAd(null);
    if (pendingChannel.current) {
      playChannel(pendingChannel.current);
      pendingChannel.current = null;
    }
  }, [playChannel]);

  // L'accueil occupe tout l'écran (liste repliée). Dès qu'une chaîne est lancée, la liste s'ouvre sur grand écran pour zapper ;
  // sur mobile elle reste en tiroir fermé.
  useEffect(() => {
    setSidebarOpen(!!activeChannel && window.matchMedia(DOCKED_SIDEBAR_QUERY).matches);
  }, [activeChannel, setSidebarOpen]);

  // « Retour » : bouton Retour d'Android, glissement de gauche à droite (comme TikTok) et touches de télécommande.
  // Ferme dans l'ordre : profil, pub en attente, liste des chaînes (mobile), chaîne en lecture, annuaire.
  useBackNavigation(
    () => ({
      profile: showProfile,
      film: !!openFilm,
      preroll: !!prerollAd,
      drawer: sidebarOpen && !window.matchMedia(DOCKED_SIDEBAR_QUERY).matches,
      channel: !!activeChannel,
      directory: activeTab === 'directory',
    }),
    (action: BackAction) => {
      switch (action) {
        case 'profile': setShowProfile(false); break;
        case 'film': setOpenFilm(null); break;
        case 'preroll': setPrerollAd(null); pendingChannel.current = null; break;
        case 'drawer': setSidebarOpen(false); break;
        case 'channel': setActiveChannel(null); setError(null); break;
        case 'directory': setActiveTab('all'); break;
      }
    },
  );

  const handleToggleSidebar = useCallback((): void => {
    setSidebarOpen(!sidebarOpen);
  }, [sidebarOpen, setSidebarOpen]);

  const resetSession = useCallback((): void => {
    setShowProfile(false);
    setActiveChannel(null);
    setSidebarOpen(true);
    setError(null);
  }, [setActiveChannel, setSidebarOpen, setError]);

  // Ferme réellement la session (Supabase + mode démo) : l'écran de connexion réapparaît ensuite.
  const handleLogout = useCallback((): void => {
    resetSession();
    void useAuthStore.getState().actions?.signOut();
  }, [resetSession]);

  const handleDeleteAccount = useCallback(async (): Promise<{ error?: string }> => {
    const actions = useAuthStore.getState().actions;
    if (!actions) return { error: 'Service indisponible' };
    const res = await actions.deleteAccount();
    if (!res.error) resetSession();
    return res;
  }, [resetSession]);

  return (
    <div className={`app-container${sidebarOpen ? ' sidebar-open' : ''}`}>
      {showIntro && <IntroSplash onDone={() => setShowIntro(false)} />}
      <Sidebar
        user={user}
        activeChannel={activeChannel}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={handleToggleSidebar}
        onSelectChannel={handleSelectChannel}
        onOpenProfile={() => setShowProfile(true)}
        channels={channels}
        isLoading={isLoading}
        loadError={loadError}
        onRetry={setRetryCount}
        error={error}
        banners={ads.banners}
        adsEnabled={ads.enabled}
        zapEnabled={!!activeChannel && !openFilm && !showProfile && !prerollAd && activeTab !== 'directory'}
      />

      <main className="main-content">
        {activeTab === 'directory' ? (
          <Directory />
        ) : (
          <>
            {activeChannel && (
              <div className="player-header animate-fade">
                <div className="now-playing">
                  <div className="live-badge">
                    <span className="live-dot" aria-hidden="true" />
                    <span className="live-text">En direct</span>
                  </div>
                  <h2 className="now-playing-title">{activeChannel.name}</h2>
                  <div className="now-playing-group">
                    {countryFlag(activeChannel.country)} {activeChannel.group}
                  </div>
                </div>
                <div className="player-logo-overlay" aria-hidden="true">
                  {activeChannel.logo ? (
                    <img src={activeChannel.logo} alt=""
                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  ) : (
                    <Tv size={24} color="var(--text-muted)" />
                  )}
                </div>
              </div>
            )}

            {error && (
              <div className="error-banner animate-fade-up" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <span>{error}</span>
                <button className="error-dismiss" onClick={() => setError(null)} aria-label="Fermer">
                  <X size={13} />
                </button>
              </div>
            )}

            <div className="video-container">
              {!activeChannel && (
                <BrowseHome channels={channels} isLoading={isLoading} onSelect={handleSelectChannel} onPlayFilm={setOpenFilm} />
              )}
              <Player
                url={activeChannel?.url ?? ''}
                backups={activeChannel?.backups}
                channelName={activeChannel ? epgKey(activeChannel) : undefined}
                remoteActive={!openFilm && !showProfile}
                onError={(msg) => {
                  setError(
                    activeChannel?.geoBlocked
                      ? "Cette chaîne est restreinte à certains pays : elle n'est probablement pas disponible depuis votre localisation."
                      : msg,
                  );
                  if (activeChannel?.url) markDead(activeChannel.url);
                }}
              />
              {prerollAd && (
                <PreRollAd
                  ad={prerollAd}
                  skipAfter={ads.preroll.skipAfter}
                  maxDuration={ads.preroll.maxDuration}
                  onComplete={handlePrerollComplete}
                  onImpression={(id) => { trackEvent('ad_impression', id); void trackAdEvent(id, 'impression'); }}
                  onClick={(id) => { trackEvent('ad_click', id); void trackAdEvent(id, 'click'); }}
                />
              )}
            </div>
          </>
        )}
      </main>

      {openFilm && <FilmPlayer film={openFilm} onClose={() => setOpenFilm(null)} />}

      {showProfile && user && (
        <Suspense fallback={null}>
          <Profile
            user={user}
            favoritesCount={favorites.size}
            onClose={() => setShowProfile(false)}
            onLogout={handleLogout}
            onDeleteAccount={user.provider !== 'demo' && user.role !== 'admin' ? handleDeleteAccount : undefined}
            onOpenAdmin={user.role === 'admin' ? () => { setShowProfile(false); void navigate('/admin'); } : undefined}
            onOpenAdMgmt={user.role === 'admin' ? () => { setShowProfile(false); void navigate('/admin'); } : undefined}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
