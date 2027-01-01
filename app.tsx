import {
  lazy,
  startTransition,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties
} from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SettingsProvider, type SidePanelView } from './context/settings_context';
import { SetupFlowProvider } from './context/setup_flow_context';
import { LibraryProvider } from './context/library_context';
import { PlayerProvider, usePlayer } from './context/player';
import { RemoteProvider } from './context/remote_context';
import { useSettings } from './context/settings_context';
import { useMediaSession } from './hooks/media_session';
import { useElectronBridge } from './hooks/electron_bridge';
import { isElectron } from './utils/electron';
import { useTrackNotifications } from './hooks/track_notifications';
import { useSpeechAnnouncements } from './hooks/speech_announcements';
import { useQueueFinishedSound } from './hooks/queue_finished_sound';
import { useSoundEffects } from './hooks/sound_effects';
import { useScrobbler } from './hooks/scrobbler';
import { use_lyrics_prefetch } from './hooks/lyrics_prefetch';
import { useAccentColor } from './hooks/accent_color';
import { useDynamicFavicon } from './hooks/dynamic_favicon';
import { useKeyboardShortcuts } from './hooks/keyboard_shortcuts';
import { usePageKeys } from './hooks/page_keys';
import { aboutPageBackdropItem } from './pages/about_sections';
import { settingsPageBackdropItem } from './pages/settings_sections';
import { IntentPage } from './intents';
import { LogoIcon, type IconProps } from './components/icons';
import { NAV_LINKS, RADIO_NAV_LINKS, Sidebar } from './components/sidebar';
import { PlayerBar } from './components/player_bar';
import { ChunkBoundary, PageLoadError } from './components/chunk_boundary';
import { HelpModal } from './components/help_modal';
import { ToastContainer } from './components/toast_container';
import { SetupLeaveModal } from './components/setup_leave_modal';
import { SleepTimerFinishedModal } from './components/sleep_timer_finished_modal';

const Radio_page = lazy(() => import('./pages/radio').then((mod) => ({ default: mod.Radio_page })));
const HomePage = lazy(() => import('./pages/home').then((mod) => ({ default: mod.HomePage })));
const LibraryPage = lazy(() => import('./pages/library').then((mod) => ({ default: mod.LibraryPage })));
const SearchPage = lazy(() => import('./pages/search').then((mod) => ({ default: mod.SearchPage })));
const ArtistsPage = lazy(() => import('./pages/artists').then((mod) => ({ default: mod.ArtistsPage })));
const ArtistDetailPage = lazy(() => import('./pages/artist_detail').then((mod) => ({ default: mod.ArtistDetailPage })));
const AlbumsPage = lazy(() => import('./pages/albums').then((mod) => ({ default: mod.AlbumsPage })));
const AlbumDetailPage = lazy(() => import('./pages/album_detail').then((mod) => ({ default: mod.AlbumDetailPage })));
const PlaylistsPage = lazy(() => import('./pages/playlists').then((mod) => ({ default: mod.PlaylistsPage })));
const PlaylistDetailPage = lazy(() => import('./pages/playlist_detail').then((mod) => ({ default: mod.PlaylistDetailPage })));
const QueuePage = lazy(() => import('./pages/queue').then((mod) => ({ default: mod.QueuePage })));
const LyricsPage = lazy(() => import('./pages/lyrics').then((mod) => ({ default: mod.LyricsPage })));
const ShareLyricsPage = lazy(() => import('./pages/share_lyrics').then((mod) => ({ default: mod.ShareLyricsPage })));
const SettingsPage = lazy(() => import('./pages/settings').then((mod) => ({ default: mod.SettingsPage })));
const AboutPage = lazy(() => import('./pages/about').then((mod) => ({ default: mod.AboutPage })));
const LastfmPage = lazy(() => import('./pages/lastfm').then((mod) => ({ default: mod.LastfmPage })));
const RemotePage = lazy(() => import('./pages/remote').then((mod) => ({ default: mod.RemotePage })));
const ToysPage = lazy(() => import('./pages/toys').then((mod) => ({ default: mod.ToysPage })));
const GuessAlbumPage = lazy(() => import('./pages/toys/album').then((mod) => ({ default: mod.GuessAlbumPage })));
const GuessPage = lazy(() => import('./pages/toys/guess').then((mod) => ({ default: mod.GuessPage })));
const MosaicPage = lazy(() => import('./pages/toys/mosaic').then((mod) => ({ default: mod.MosaicPage })));
const SetupFlowPage = lazy(() => import('./pages/setup_flow').then((mod) => ({ default: mod.SetupFlowPage })));
const FullscreenPlayer = lazy(() => import('./components/fs_player').then((mod) => ({ default: mod.FullscreenPlayer })));
const SidePanel = lazy(() => import('./components/side_panel').then((mod) => ({ default: mod.SidePanel })));

const SIDE_PANEL_MEDIA = '(min-width: 1100px)';
const SIDE_PANEL_EXIT_FALLBACK_MS = 320;

function sidePanelShowsFullPage(view: SidePanelView, pathname: string): boolean {
  return view === 'queue' ? pathname === '/queue' : pathname === '/lyrics';
}

function MediaBridge() {
  useMediaSession();
  useElectronBridge();
  useTrackNotifications();
  useSpeechAnnouncements();
  useSoundEffects();
  useQueueFinishedSound();
  useScrobbler();
  use_lyrics_prefetch();
  return null;
}

function KeyboardShortcuts({ toggleFullscreen }: { toggleFullscreen: () => void }) {
  useKeyboardShortcuts({ toggleFullscreen });
  return null;
}

type BackdropItem = { path: string; icon?: ComponentType<IconProps>; src?: string };
type BackdropPhase = 'entering' | 'visible' | 'leaving';

const XEBRINE_BACKDROP: BackdropItem = { path: 'xebrine', icon: LogoIcon };

function pageNavItem(pathname: string): BackdropItem | null {
  const aboutBackdrop = aboutPageBackdropItem(pathname);
  if (aboutBackdrop) {
    return aboutBackdrop;
  }
  const settingsBackdrop = settingsPageBackdropItem(pathname);
  if (settingsBackdrop) {
    return settingsBackdrop;
  }
  if (pathname === '/') return NAV_LINKS[0];
  const radioBackdrop = RADIO_NAV_LINKS.find(item => pathname === item.path);
  if (radioBackdrop) return radioBackdrop;
  if (pathname === '/radio/search') return NAV_LINKS.find(item => item.path === '/search') ?? null;
  return (
    NAV_LINKS.slice(1).find(
      (item) => pathname === item.path || pathname.startsWith(`${item.path}/`)
    ) ?? null
  );
}

function PageIconBackdrop() {
  const { pathname } = useLocation();
  const { settings } = useSettings();
  const { current, radio_station, artworkUrl } = usePlayer();
  const cover_item = useMemo<BackdropItem | null>(
    () =>
      artworkUrl
        ? { path: `cover:${radio_station?.stationuuid ?? current?.key ?? ''}`, src: artworkUrl }
        : null,
    [artworkUrl]
  );
  const item =
    settings.backgroundIcon === 'cover'
      ? cover_item ?? XEBRINE_BACKDROP
      : settings.backgroundIcon === 'xebrine'
        ? XEBRINE_BACKDROP
        : pageNavItem(pathname);
  const requestedItemRef = useRef<BackdropItem | null>(item);
  requestedItemRef.current = item;
  const [displayedItem, setDisplayedItem] = useState<BackdropItem | null>(item);
  const [phase, setPhase] = useState<BackdropPhase>('visible');

  useEffect(() => {
    if (phase !== 'visible') return;
    if (item?.path === displayedItem?.path) {
      if (item?.src !== displayedItem?.src) setDisplayedItem(item);
      return;
    }
    if (displayedItem) {
      setPhase('leaving');
    } else if (item) {
      setDisplayedItem(item);
      setPhase('entering');
    }
  }, [item, displayedItem, phase]);

  const finishAnimation = () => {
    const requestedItem = requestedItemRef.current;
    if (phase === 'leaving') {
      setDisplayedItem(requestedItem);
      setPhase(requestedItem ? 'entering' : 'visible');
      return;
    }
    if (phase === 'entering') {
      setPhase(requestedItem?.path === displayedItem?.path ? 'visible' : 'leaving');
    }
  };

  return (
    <div className="xe_page-backdrops" aria-hidden="true">
      {displayedItem && (
        <div
          className={`xe_page-backdrop xe_page-backdrop--${phase}${displayedItem.src ? ' xe_page-backdrop--cover' : ''}`}
          key={displayedItem.path}
          onAnimationEnd={finishAnimation}
        >
          {displayedItem.src && <img src={displayedItem.src} alt="" />}
          {displayedItem.icon && <displayedItem.icon size={666} />}
        </div>
      )}
    </div>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [fullscreenMounted, setFullscreenMounted] = useState(false);
  const [playerBarCollapsed, setPlayerBarCollapsed] = useState(false);
  const [sidePanelSupported, setSidePanelSupported] = useState(
    () => window.matchMedia(SIDE_PANEL_MEDIA).matches
  );
  const { current, radio_station, artworkUrl, isPlaying } = usePlayer();
  const { settings, update } = useSettings();
  const sidePanelAvailable = sidePanelSupported && !fullscreenOpen;
  const sidePanelOpen = settings.sidePanelOpen && sidePanelAvailable;
  const [sidePanelMounted, setSidePanelMounted] = useState(sidePanelOpen);
  const [sidePanelVisible, setSidePanelVisible] = useState(false);
  const accent = useAccentColor(artworkUrl);
  useDynamicFavicon(Boolean(current || radio_station), accent.accent, isPlaying);
  const page_key_cursor_path = usePageKeys(settings.pageKeyMode);
  const accentStyle = useMemo(
    () =>
      ({
        '--accent': accent.accent,
        '--accent-bright': accent.accentBright,
        '--accent-text': accent.accentText,
        '--accent-soft': accent.accentSoft,
        '--accent-glow': accent.accentGlow,
        '--accent-wash': accent.accentWash
      }) as CSSProperties,
    [accent]
  );

  useEffect(() => {
    document.documentElement.style.setProperty('--xe-active-accent', accent.accent);
    return () => {
      document.documentElement.style.removeProperty('--xe-active-accent');
    };
  }, [accent.accent]);

  useEffect(() => {
    document.documentElement.classList.toggle('xe_reduced-motion', settings.reducedMotion);
  }, [settings.reducedMotion]);

  useEffect(() => {
    document.documentElement.classList.toggle('xe_disable-transparency', settings.disableTransparencyEffects);
  }, [settings.disableTransparencyEffects]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    if (!current && !radio_station) setFullscreenOpen(false);
  }, [current, radio_station]);

  useEffect(() => {
    const media = window.matchMedia(SIDE_PANEL_MEDIA);
    const handleChange = () => setSidePanelSupported(media.matches);
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const openFullscreen = () =>
    startTransition(() => {
      setFullscreenMounted(true);
      setFullscreenOpen(true);
    });

  const toggleFullscreen = () => {
    if (fullscreenOpen) setFullscreenOpen(false);
    else openFullscreen();
  };

  useEffect(() => {
    if (sidePanelOpen) {
      if (!sidePanelMounted) {
        startTransition(() => setSidePanelMounted(true));
        return;
      }
      let nextFrame = 0;
      const firstFrame = window.requestAnimationFrame(() => {
        nextFrame = window.requestAnimationFrame(() => setSidePanelVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(firstFrame);
        window.cancelAnimationFrame(nextFrame);
      };
    }

    setSidePanelVisible(false);
    if (!sidePanelSupported || settings.reducedMotion) {
      setSidePanelMounted(false);
      return;
    }
    const fallback = window.setTimeout(() => setSidePanelMounted(false), SIDE_PANEL_EXIT_FALLBACK_MS);
    return () => window.clearTimeout(fallback);
  }, [sidePanelOpen, sidePanelMounted, sidePanelSupported, settings.reducedMotion]);

  useEffect(() => {
    if (!fullscreenOpen || (!current && !radio_station)) return;
    const previous = document.title;
    const { title, artist } = radio_station ? { title: radio_station.name, artist: 'Live radio' } : current!.track;
    document.title = isElectron ? `${title} by ${artist}` : `${title} by ${artist} / Xebrine`;
    return () => {
      document.title = previous;
    };
  }, [fullscreenOpen, current, radio_station]);

  return (
    <div
      className={`xe_xebrine${settings.playerBarPosition === 'top' ? ' xe_xebrine--player-top' : ''}${
        settings.playerBarSidebarPosition === 'aside' && !fullscreenOpen ? ' xe_xebrine--player-aside' : ''
      }${
        settings.playerBarSidebarPosition === 'aside' &&
        settings.playerBarAsideIncludesSidePanel &&
        !fullscreenOpen
          ? ' xe_xebrine--player-aside-side-panel'
          : ''
      }${
        settings.playerBarLayout === 'compact' ? ' xe_xebrine--player-compact' : ''
      }`}
      style={accentStyle}
    >
      <Sidebar
        onOpenFullscreen={openFullscreen}
        page_key_cursor_path={page_key_cursor_path}
      />
      <main className="xe_main">
        <div className="xe_route-view">
          {settings.backgroundIcon !== 'off' && <PageIconBackdrop />}
          <ChunkBoundary reset_key={pathname} fallback={<PageLoadError />}>
            <Suspense fallback={null}>
              <Routes>
                <Route path="/radio/:tab" element={<Radio_page />} />
                <Route path="/radio" element={<Radio_page />} />
                <Route path="/" element={<HomePage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/artists" element={<ArtistsPage />} />
                <Route path="/artists/:artistName" element={<ArtistDetailPage />} />
                <Route path="/albums/:artistName/:albumName" element={<AlbumDetailPage />} />
                <Route path="/albums" element={<AlbumsPage />} />
                <Route path="/playlists/:playlistName" element={<PlaylistDetailPage />} />
                <Route path="/playlists" element={<PlaylistsPage />} />
                <Route path="/queue" element={<QueuePage />} />
                <Route path="/lyrics" element={<LyricsPage />} />
                <Route path="/lyrics/share" element={<ShareLyricsPage />} />
                <Route path="/settings" element={<Navigate to="/settings/preferences" replace />} />
                <Route path="/settings/scrobbling" element={<Navigate to="/lastfm" replace />} />
                <Route path="/settings/toys" element={<Navigate to="/settings/miscellaneous" replace />} />
                <Route path="/settings/:section" element={<SettingsPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/about/:section" element={<AboutPage />} />
                <Route path="/i/flow/setup" element={<SetupFlowPage />} />
                <Route path="/intent/:intent" element={<IntentPage />} />
                <Route path="/lastfm" element={<LastfmPage />} />
                <Route path="/remote" element={<RemotePage />} />
                <Route path="/toys" element={<ToysPage />} />
                <Route path="/toys/mosaic" element={<MosaicPage />} />
                <Route path="/toys/guess" element={<GuessPage />} />
                <Route path="/toys/album" element={<GuessAlbumPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ChunkBoundary>
        </div>
      </main>
      <ChunkBoundary reset_key={sidePanelMounted} on_fail={() => update({ sidePanelOpen: false })}>
        <Suspense fallback={null}>
          {sidePanelMounted && (
            <SidePanel
              open={sidePanelVisible}
              view={settings.sidePanelView}
              pageOpen={sidePanelShowsFullPage(settings.sidePanelView, pathname)}
              onViewChange={(view) => startTransition(() => update({ sidePanelView: view }))}
              onClose={() => update({ sidePanelOpen: false })}
              onHidden={() => {
                if (!sidePanelOpen) setSidePanelMounted(false);
              }}
            />
          )}
        </Suspense>
      </ChunkBoundary>
      <ChunkBoundary
        reset_key={fullscreenMounted}
        on_fail={() => {
          setFullscreenOpen(false);
          setFullscreenMounted(false);
        }}
      >
        <Suspense fallback={null}>
          {fullscreenMounted && (
            <FullscreenPlayer
              open={fullscreenOpen}
              playerBarCollapsed={playerBarCollapsed}
              onClose={() => setFullscreenOpen(false)}
            />
          )}
        </Suspense>
      </ChunkBoundary>
      <PlayerBar
        collapsed={playerBarCollapsed}
        fullscreenOpen={fullscreenOpen && Boolean(current || radio_station)}
        onCollapsedChange={setPlayerBarCollapsed}
        onToggleFullscreen={toggleFullscreen}
        sidePanelOpen={sidePanelOpen}
        sidePanelAvailable={sidePanelAvailable}
        lyricsSidePanelActive={
          (sidePanelOpen || sidePanelMounted) &&
          settings.sidePanelView === 'lyrics' &&
          !sidePanelShowsFullPage('lyrics', pathname)
        }
        onToggleSidePanel={() => {
          if (sidePanelAvailable) update({ sidePanelOpen: !settings.sidePanelOpen });
        }}
      />
      <MediaBridge />
      <KeyboardShortcuts
        toggleFullscreen={() => {
          if (current || radio_station) toggleFullscreen();
        }}
      />
      <ToastContainer />
      <SleepTimerFinishedModal />
      <HelpModal on_navigate={() => setFullscreenOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <SetupFlowProvider>
      <SettingsProvider>
        <LibraryProvider>
          <PlayerProvider>
            <RemoteProvider>
              <Shell />
            </RemoteProvider>
          </PlayerProvider>
        </LibraryProvider>
      </SettingsProvider>
      <SetupLeaveModal />
    </SetupFlowProvider>
  );
}
