import {
  lazy,
  startTransition,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode
} from 'react';
import { useNavigate } from 'react-router-dom';
import { MAX_VOLUME, REMOTE_LOCK_MESSAGE, usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import { useLibrary } from '../context/library_context';
import { Spinner } from './spinner';
import { radio_station_menu_items } from '../utils/radio_menu';
import { radio_details } from '../utils/radio_station';
import { ScrollingText } from './scrolling_text';
import { Scrubber } from './scrubber';
import { Slider } from './slider';
import { ContextMenu, type ContextMenuItem } from './context_menu';
import { toast } from '../utils/toast';
import { volumeBoostTier } from '../utils/format';
import { toSlugParam } from '../utils/slug';
import { displayArtist } from '../utils/groups';
import { useTrackMenu } from '../hooks/track_menu';
import { search_menu_item } from '../utils/search_menu';
import { intelligentShuffle } from '../queue/shuffle';
import { getRecentIds } from '../queue/history';
import {
  AutoMixIcon,
  AutoPlayIcon,
  ChevronRightIcon,
  CopyIcon,
  ExternalLinkIcon,
  Forward10Icon,
  GridIcon,
  HeartIcon,
  LastfmMarkIcon,
  ListIcon,
  PersonIcon,
  PlayNextIcon,
  PlusIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PrevIcon,
  RepeatIcon,
  RepeatOneIcon,
  Rewind10Icon,
  LastfmIcon,
  MoreIcon,
  SidePanelIcon,
  SettingsAppearanceIcon,
  ShuffleIcon,
  VisualizerIcon,
  VolumeIcon
} from './icons';
import { useLastfmSession } from '../hooks/lastfm_session';
import { useScrobbleStatus } from '../hooks/scrobble_status';
import { SCROBBLE_STATUS_LABEL } from '../utils/scrobble_status';
import { AUTO_PLAY_LABELS, AUTO_PLAY_LEVELS } from '../queue/auto_play';
import { ExplicitBadge } from './explicit_badge';
import { fetchLovedStatus, setLovedTrack } from '../api/lastfm';
import { ChunkBoundary } from './chunk_boundary';
import { SleepTimerControl } from './sleep_timer';
import { UpdateDrawer } from './update_drawer';
import { is_online, use_online } from '../hooks/online_status';
import { CoverPlaceholder } from './cover_placeholder';

const Visualizer = lazy(() => import('./visualizer').then((mod) => ({ default: mod.Visualizer })));
const ScanDrawer = lazy(() => import('./scan_drawer').then((mod) => ({ default: mod.ScanDrawer })));
const AutoMixDrawer = lazy(() => import('./auto_mix_drawer').then((mod) => ({ default: mod.AutoMixDrawer })));
const CoverModal = lazy(() => import('./cover_modal').then((mod) => ({ default: mod.CoverModal })));

const CONTEXT_MENU_ICON = 16;

interface PlayerBarProps {
  collapsed?: boolean;
  fullscreenOpen?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  onToggleFullscreen?: () => void;
  sidePanelOpen?: boolean;
  sidePanelAvailable?: boolean;
  lyricsSidePanelActive?: boolean;
  onToggleSidePanel?: () => void;
}

export type SecondaryToolId = 'automix' | 'sleep' | 'lastfm' | 'autoplay' | 'side-panel';
type PlayerFieldMenu = 'track' | 'artist' | 'album';

const SECONDARY_TOOL_WIDTH: Record<SecondaryToolId, number> = {
  automix: 76,
  sleep: 68,
  lastfm: 100,
  autoplay: 42,
  'side-panel': 42
};
const SECONDARY_COLLAPSE_ORDER: SecondaryToolId[] = [
  'lastfm',
  'automix',
  'sleep',
  'autoplay',
  'side-panel'
];
const PRIMARY_VOLUME_CONTROLS_WIDTH = 150;
const FLYOUT_TRIGGER_WIDTH = 42;

export function collapsedSecondaryTools(
  width: number,
  hasLastfm: boolean,
  hasSidePanel: boolean,
  showAutoMix: boolean,
  showSleepTimer: boolean
): Set<SecondaryToolId> {
  const availableTools = SECONDARY_COLLAPSE_ORDER.filter(
    (id) =>
      (id !== 'lastfm' || hasLastfm) &&
      (id !== 'side-panel' || hasSidePanel) &&
      (id !== 'automix' || showAutoMix) &&
      (id !== 'sleep' || showSleepTimer)
  );
  let requiredWidth =
    PRIMARY_VOLUME_CONTROLS_WIDTH +
    availableTools.reduce((total, id) => total + SECONDARY_TOOL_WIDTH[id], 0);
  const collapsed = new Set<SecondaryToolId>();

  for (const id of availableTools) {
    if (requiredWidth <= width) break;
    collapsed.add(id);
    requiredWidth -= SECONDARY_TOOL_WIDTH[id];
    if (collapsed.size === 1) requiredWidth += FLYOUT_TRIGGER_WIDTH;
  }
  return collapsed;
}

export function PlayerBar({
  collapsed = false,
  fullscreenOpen = false,
  onCollapsedChange,
  onToggleFullscreen,
  sidePanelOpen = false,
  sidePanelAvailable = true,
  lyricsSidePanelActive = false,
  onToggleSidePanel
}: PlayerBarProps) {
  const navigate = useNavigate();
  const {
    current,
    radio_station,
    radio_connecting,
    guess,
    isPlaying,
    volume,
    shuffled,
    repeatMode,
    artworkUrl,
    artwork_loading,
    loadError,
    currentTime,
    duration,
    togglePlay,
    play_radio,
    playNow,
    next,
    prev,
    seek,
    get_playback_time,
    enqueueNext,
    enqueueEnd,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    getAnalyser,
    autoMixEnabled,
    autoMixPhase,
    autoMixColor,
    toggleAutoMix,
    remoteLocked
  } = usePlayer();
  const { settings, update } = useSettings();
  const { tracks, scanning, scanReport } = useLibrary();
  const { buildMenu, cover_modal: track_cover_modal } = useTrackMenu();
  const lastfm = useLastfmSession();
  const online = use_online();
  const scrobbleStatus = useScrobbleStatus();
  const lastAudibleVolumeRef = useRef(volume > 0 ? volume : 0.8);
  const [visualizerOn, setVisualizerOn] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [nowEntering, setNowEntering] = useState(false);
  const [scrobbleMenu, setScrobbleMenu] = useState<{ x: number; y: number } | null>(null);
  const [auto_play_menu, set_auto_play_menu] = useState<{ x: number; y: number } | null>(null);
  const [radio_menu, set_radio_menu] = useState<{ x: number; y: number } | null>(null);
  const [player_bar_menu, set_player_bar_menu] = useState<{ x: number; y: number } | null>(null);
  const [field_context_menu, set_field_context_menu] = useState<{
    x: number;
    y: number;
    type: PlayerFieldMenu;
  } | null>(null);
  const [secondaryToolsOpen, setSecondaryToolsOpen] = useState(false);
  const secondaryToolsRef = useRef<HTMLDivElement | null>(null);
  const volumeControlsRef = useRef<HTMLDivElement | null>(null);
  const [volumeControlsWidth, setVolumeControlsWidth] = useState(0);
  const scrubberSlotRef = useRef<HTMLDivElement | null>(null);
  const previousScrubberRectRef = useRef<DOMRect | null>(null);
  const [trackLoved, setTrackLoved] = useState(false);
  const [loveKnown, setLoveKnown] = useState(false);
  const [loveLoading, setLoveLoading] = useState(false);
  const [loveSaving, setLoveSaving] = useState(false);
  const loveRequestRef = useRef(0);
  const [playlist_detail_is_album, set_playlist_detail_is_album] = useState(false);
  const [playlist_detail_fading, set_playlist_detail_fading] = useState(false);
  const [playlist_detail_hovered, set_playlist_detail_hovered] = useState(false);
  const [cover_open, set_cover_open] = useState(false);
  const [scan_drawer_mounted, set_scan_drawer_mounted] = useState(false);
  const [auto_mix_drawer_mounted, set_auto_mix_drawer_mounted] = useState(false);
  const playlist_detail_timeout_ref = useRef<number | null>(null);
  const playlist_detail_key_ref = useRef<string | null>(null);

  const track = current?.track ?? null;
  const playlist_source = current?.source?.type === 'playlist' ? current.source : null;
  const playlist_detail_key = playlist_source && track ? `${track.id}:${playlist_source.name}` : null;
  const artist_tracks = useMemo(() => {
    if (!track) return [];
    const artist = displayArtist(track).toLowerCase();
    const matches = tracks.filter(item => displayArtist(item).toLowerCase() === artist);
    return matches.length > 0 ? matches : [track];
  }, [track, tracks]);
  const album_tracks = useMemo(() => {
    if (!track) return [];
    const artist = displayArtist(track).toLowerCase();
    const album = track.album.toLowerCase();
    const matches = tracks.filter(
      item => displayArtist(item).toLowerCase() === artist && item.album.toLowerCase() === album
    );
    return matches.length > 0 ? matches : [track];
  }, [track, tracks]);
  const compact_detail_text = useMemo(() => {
    if (!track) return '';
    const artist = displayArtist(track);
    if (playlist_source) return `from ${playlist_source.name} by ${artist} on ${track.album}`;
    return `by ${artist} on ${track.album}`;
  }, [track, playlist_source]);
  const playerAtTop = settings.playerBarPosition === 'top';
  const compact = settings.playerBarLayout === 'compact';
  const hadTrackRef = useRef(Boolean(track));
  const volumeLevel = volume <= 0 ? 0 : volume < 0.34 ? 1 : volume < 0.67 ? 2 : 3;
  const boostTier = volumeBoostTier(volume);
  const boosted = boostTier > 0;
  const elapsedProgress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const playlist_detail_should_show_album =
    Boolean(playlist_source) &&
    !playlist_detail_hovered &&
    duration > 0 &&
    Math.floor(elapsedProgress / 8) % 2 === 1;
  const collapsedTools = collapsedSecondaryTools(
    volumeControlsWidth,
    Boolean(lastfm),
    sidePanelAvailable,
    settings.showAutoMixPill,
    settings.showSleepTimerPill
  );
  const hasCollapsedTools = collapsedTools.size > 0;
  if (volume > 0) lastAudibleVolumeRef.current = volume;
  const scan_drawer_needed = Boolean(scanning || scanReport);

  useEffect(() => {
    if (scan_drawer_needed) startTransition(() => set_scan_drawer_mounted(true));
  }, [scan_drawer_needed]);

  useEffect(() => {
    if (autoMixEnabled) startTransition(() => set_auto_mix_drawer_mounted(true));
  }, [autoMixEnabled]);

  useEffect(() => {
    return () => {
      if (playlist_detail_timeout_ref.current) window.clearTimeout(playlist_detail_timeout_ref.current);
    };
  }, []);

  useEffect(() => {
    const is_new_track = playlist_detail_key_ref.current !== playlist_detail_key;
    playlist_detail_key_ref.current = playlist_detail_key;

    if (!playlist_detail_key || is_new_track) {
      if (playlist_detail_timeout_ref.current) window.clearTimeout(playlist_detail_timeout_ref.current);
      playlist_detail_timeout_ref.current = null;
      set_playlist_detail_fading(false);
      set_playlist_detail_is_album(false);
      return;
    }
    if (playlist_detail_is_album === playlist_detail_should_show_album) {
      if (!playlist_detail_fading) return;
      if (playlist_detail_timeout_ref.current) window.clearTimeout(playlist_detail_timeout_ref.current);
      playlist_detail_timeout_ref.current = null;
      set_playlist_detail_fading(false);
      return;
    }
    if (settings.reducedMotion) {
      set_playlist_detail_is_album(playlist_detail_should_show_album);
      return;
    }

    set_playlist_detail_fading(true);
    playlist_detail_timeout_ref.current = window.setTimeout(() => {
      set_playlist_detail_is_album(playlist_detail_should_show_album);
      set_playlist_detail_fading(false);
      playlist_detail_timeout_ref.current = null;
    }, 160);

    return () => {
      if (playlist_detail_timeout_ref.current) window.clearTimeout(playlist_detail_timeout_ref.current);
    };
  }, [
    playlist_detail_is_album,
    playlist_detail_key,
    playlist_detail_should_show_album,
    settings.reducedMotion
  ]);

  useEffect(() => {
    document.documentElement.classList.toggle('xe_player-hidden', collapsed);
    if (collapsed) setSecondaryToolsOpen(false);
    return () => document.documentElement.classList.remove('xe_player-hidden');
  }, [collapsed]);

  useEffect(() => {
    if (!secondaryToolsOpen) return;
    const closeOnOutsideClick = (event: globalThis.MouseEvent) => {
      if (secondaryToolsRef.current?.contains(event.target as Node)) return;
      setSecondaryToolsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setSecondaryToolsOpen(false);
    };
    const closeOnResize = () => setSecondaryToolsOpen(false);
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', closeOnResize);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', closeOnResize);
    };
  }, [secondaryToolsOpen]);

  useEffect(() => {
    if (!hasCollapsedTools) setSecondaryToolsOpen(false);
  }, [hasCollapsedTools]);

  useLayoutEffect(() => {
    const controls = volumeControlsRef.current;
    if (!controls) return;
    const updateWidth = () => setVolumeControlsWidth(Math.round(controls.getBoundingClientRect().width));
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(controls);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const hasTrack = Boolean(track);
    if (hasTrack && !hadTrackRef.current) setNowEntering(true);
    hadTrackRef.current = hasTrack;
  }, [track]);

  useEffect(() => {
    const requestId = ++loveRequestRef.current;
    if (!track || !lastfm || !settings.lastfmLovedTracks) {
      setTrackLoved(false);
      setLoveKnown(false);
      setLoveLoading(false);
      setLoveSaving(false);
      return;
    }
    const controller = new AbortController();
    setLoveKnown(false);
    setLoveLoading(online);
    setLoveSaving(false);
    if (!online) return;
    fetchLovedStatus(lastfm.username, track.artist, track.title, controller.signal)
      .then((loved) => {
        if (requestId !== loveRequestRef.current) return;
        setTrackLoved(loved);
        setLoveKnown(true);
        setLoveLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted || requestId !== loveRequestRef.current) return;
        setLoveKnown(false);
        setLoveLoading(false);
      });
    return () => controller.abort();
  }, [lastfm?.sessionKey, lastfm?.username, settings.lastfmLovedTracks, track?.artist, track?.id, track?.title, online]);

  useLayoutEffect(() => {
    const slot = scrubberSlotRef.current;
    if (!slot) return;
    const next = slot.getBoundingClientRect();
    const previous = previousScrubberRectRef.current;
    previousScrubberRectRef.current = next;
    if (!previous || settings.reducedMotion) return;

    slot.animate(
      [
        { transform: `translateY(${previous.top - next.top}px)`, opacity: 0.72 },
        { transform: 'translateY(0)', opacity: 1 }
      ],
      { duration: 260, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }
    );
  }, [settings.playerBarSliderPosition, settings.reducedMotion]);

  const copyField = (field: 'title' | 'artist' | 'album', value: string) => {
    navigator.clipboard
      .writeText(value)
      .then(() => toast.success(`Copied the ${field}`, 800))
      .catch(() => toast.error(`Couldn't copy the ${field}`));
  };

  const openField = (field: 'title' | 'artist' | 'album') => {
    if (!track) return;
    if (fullscreenOpen) onToggleFullscreen?.();
    const artistSlug = toSlugParam(displayArtist(track));
    if (field === 'artist') {
      navigate(`/artists/${artistSlug}`);
    } else {
      navigate(`/albums/by:${artistSlug}/${toSlugParam(track.album)}`, { state: { from: `/artists/${artistSlug}` } });
    }
  };

  const handleFieldClick = (field: 'title' | 'artist' | 'album') => {
    openField(field);
  };

  const open_playlist_source = () => {
    if (!playlist_source) return;
    if (fullscreenOpen) onToggleFullscreen?.();
    navigate(`/playlists/${toSlugParam(playlist_source.name)}`);
  };

  const open_radio_station = () => {
    if (!radio_station) return;
    if (fullscreenOpen) onToggleFullscreen?.();
    navigate(`/radio?station=${encodeURIComponent(radio_station.stationuuid)}`);
  };

  const handleFieldContextMenu = (e: MouseEvent, field: 'title' | 'artist' | 'album') => {
    if (!track) return;
    e.preventDefault();
    set_field_context_menu({
      x: e.clientX,
      y: e.clientY,
      type: field === 'title' ? 'track' : field
    });
  };

  const compact_detail_link = (field: 'artist' | 'album', label: string) => (
    <span
      role="button"
      tabIndex={0}
      className="xe_player-bar__detail-link"
      title={fieldTooltip(field)}
      onClick={(event) => {
        event.stopPropagation();
        handleFieldClick(field);
      }}
      onContextMenu={(event) => {
        event.stopPropagation();
        handleFieldContextMenu(event, field);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          handleFieldClick(field);
        }
      }}
    >
      {label}
    </span>
  );

  const fieldTooltip = (field: 'title' | 'artist' | 'album') => {
    const target = field === 'artist' ? track!.artist : track!.album;
    return `Go to "${target}" (right-click for options)`;
  };

  const player_field_menu_items = (): ContextMenuItem[] => {
    if (!track || !field_context_menu) return [];
    if (field_context_menu.type === 'track') return buildMenu(track);
    if (field_context_menu.type === 'artist') {
      return [
        {
          label: 'Open this artist',
          heading: 'Navigation...',
          icon: <PersonIcon size={CONTEXT_MENU_ICON} />,
          onSelect: () => openField('artist')
        },
        {
          label: 'Shuffle all music',
          heading: 'Queue...',
          icon: <ShuffleIcon size={CONTEXT_MENU_ICON} />,
          onSelect: () =>
            playNow(
              intelligentShuffle(artist_tracks, item => ({ id: item.id, artist: item.artist }), getRecentIds()),
              0
            )
        },
        {
          label: 'Enqueue all music',
          icon: <PlusIcon size={CONTEXT_MENU_ICON} />,
          onSelect: () => enqueueEnd(artist_tracks),
          submenu: [
            {
              label: 'Play all music next',
              icon: <PlayNextIcon size={CONTEXT_MENU_ICON} />,
              onSelect: () => enqueueNext(artist_tracks)
            },
            {
              label: 'Play all music now',
              icon: <PlayIcon size={CONTEXT_MENU_ICON} />,
              onSelect: () => playNow(artist_tracks, 0)
            }
          ]
        },
        {
          ...search_menu_item(displayArtist(track), settings.searchEngine, settings.customSearchUrl),
          separatorBefore: true
        },
        {
          label: 'Copy name',
          icon: <CopyIcon size={CONTEXT_MENU_ICON} />,
          onSelect: () => copyField('artist', displayArtist(track))
        }
      ];
    }
    return [
      {
        label: 'Open album artist',
        heading: 'Navigation...',
        icon: <PersonIcon size={CONTEXT_MENU_ICON} />,
        onSelect: () => openField('artist')
      },
      search_menu_item(
        `${track.album} by ${displayArtist(track)}`,
        settings.searchEngine,
        settings.customSearchUrl
      ),
      {
        label: 'Copy name',
        icon: <CopyIcon size={CONTEXT_MENU_ICON} />,
        onSelect: () => copyField('album', `${track.album} by ${displayArtist(track)}`)
      },
      {
        label: 'Enqueue this album',
        heading: 'Queue...',
        icon: <PlusIcon size={CONTEXT_MENU_ICON} />,
        onSelect: () => enqueueEnd(album_tracks),
        submenu: [
          {
            label: 'Play this album next',
            icon: <PlayNextIcon size={CONTEXT_MENU_ICON} />,
            onSelect: () => enqueueNext(album_tracks)
          },
          {
            label: 'Play this album now',
            icon: <PlayIcon size={CONTEXT_MENU_ICON} />,
            onSelect: () => playNow(album_tracks, 0)
          }
        ]
      },
      {
        label: 'Shuffle this album',
        icon: <ShuffleIcon size={CONTEXT_MENU_ICON} />,
        onSelect: () =>
          playNow(
            intelligentShuffle(album_tracks, item => ({ id: item.id, artist: item.artist }), getRecentIds()),
            0
          )
      }
    ];
  };

  const toggleMute = () => {
    if (volume > 0) {
      lastAudibleVolumeRef.current = volume;
      setVolume(0);
    } else {
      setVolume(lastAudibleVolumeRef.current || 0.8);
    }
  };

  const toggleVisualizer = () => {
    if (!visualizerOn) setAnalyser(getAnalyser());
    startTransition(() => setVisualizerOn(!visualizerOn));
  };

  const toggleTrackLoved = () => {
    if (!track || !lastfm || !loveKnown || loveSaving) return;
    if (!is_online()) {
      toast.info('Reconnect to update loved tracks');
      return;
    }
    const requestId = ++loveRequestRef.current;
    const nextLoved = !trackLoved;
    setTrackLoved(nextLoved);
    setLoveSaving(true);
    setLovedTrack(lastfm.sessionKey, track.artist, track.title, nextLoved)
      .catch((error: unknown) => {
        if (requestId !== loveRequestRef.current) return;
        setTrackLoved(!nextLoved);
        const message = error instanceof Error ? error.message : 'Unknown error';
        toast.error(`${message}`);
      })
      .finally(() => {
        if (requestId === loveRequestRef.current) setLoveSaving(false);
      });
  };

  const autoMixLabel = autoMixEnabled ? 'On' : 'Off';
  const autoMixBusy = autoMixEnabled && (autoMixPhase === 'analyzing-current' || autoMixPhase === 'analyzing-next');
  const scrobbleMenuItems: ContextMenuItem[] = lastfm
    ? [
        {
          label: settings.scrobbleEnabled ? 'Disable scrobbling' : 'Enable scrobbling',
          heading: 'Last.fm...',
          icon: <LastfmIcon size={CONTEXT_MENU_ICON} />,
          onSelect: () => update({ scrobbleEnabled: !settings.scrobbleEnabled })
        },
        {
          label: 'Go to Last.fm settings',
          icon: <LastfmMarkIcon size={CONTEXT_MENU_ICON} />,
          onSelect: () => {
            if (fullscreenOpen) onToggleFullscreen?.();
            navigate('/lastfm');
          }
        },
        {
          label: 'Open profile',
          icon: <ExternalLinkIcon size={CONTEXT_MENU_ICON} />,
          onSelect: () => {
            window.open(
              `https://www.last.fm/user/${encodeURIComponent(lastfm.username)}`,
              '_blank',
              'noopener,noreferrer'
            );
          }
        }
      ]
    : [];
  const auto_play_menu_items: ContextMenuItem[] = AUTO_PLAY_LEVELS.map((level, index) => ({
    label: AUTO_PLAY_LABELS[level],
    heading: index === 0 ? 'Switch mode...' : undefined,
    icon: <AutoPlayIcon size={CONTEXT_MENU_ICON} />,
    checked: settings.autoPlayLevel === level,
    onSelect: () => update({ autoPlayLevel: level })
  }));
  const player_bar_menu_items: ContextMenuItem[] = [
    {
      label: 'Position',
      icon: <SettingsAppearanceIcon size={CONTEXT_MENU_ICON} />,
      submenu: [
        {
          label: 'Top',
          checked: settings.playerBarPosition === 'top',
          onSelect: () => update({ playerBarPosition: 'top' })
        },
        {
          label: 'Bottom',
          checked: settings.playerBarPosition === 'bottom',
          onSelect: () => update({ playerBarPosition: 'bottom' })
        }
      ]
    },
    {
      label: 'Layout',
      icon: <GridIcon size={CONTEXT_MENU_ICON} />,
      submenu: [
        {
          label: 'Compact',
          checked: settings.playerBarLayout === 'compact',
          onSelect: () => update({ playerBarLayout: 'compact' })
        },
        {
          label: 'Comfortable',
          checked: settings.playerBarLayout === 'comfortable',
          onSelect: () => update({ playerBarLayout: 'comfortable' })
        }
      ]
    },
    {
      label: 'Sidebar placement',
      icon: <SidePanelIcon size={CONTEXT_MENU_ICON} />,
      submenu: [
        {
          label: 'Full-width',
          checked: settings.playerBarSidebarPosition === 'below',
          onSelect: () => update({ playerBarSidebarPosition: 'below' })
        },
        {
          label: 'Beside sidebar',
          checked: settings.playerBarSidebarPosition === 'aside',
          onSelect: () => update({ playerBarSidebarPosition: 'aside' })
        }
      ]
    },
    {
      label: 'Scrubber position',
      icon: <ListIcon size={CONTEXT_MENU_ICON} />,
      submenu: [
        {
          label: 'Above',
          checked: settings.playerBarSliderPosition === 'above',
          onSelect: () => update({ playerBarSliderPosition: 'above' })
        },
        {
          label: 'Below',
          checked: settings.playerBarSliderPosition === 'below',
          onSelect: () => update({ playerBarSliderPosition: 'below' })
        }
      ]
    },
    {
      label: 'Scrubber style',
      icon: <VisualizerIcon size={CONTEXT_MENU_ICON} />,
      submenu: [
        {
          label: 'Waveform',
          checked: settings.playerBarSliderStyle === 'waveform',
          onSelect: () => update({ playerBarSliderStyle: 'waveform' })
        },
        {
          label: 'Line',
          checked: settings.playerBarSliderStyle === 'line',
          onSelect: () => update({ playerBarSliderStyle: 'line' })
        }
      ]
    }
  ];
  const jump = (seconds: number) => {
    const target = get_playback_time() + seconds;
    seek(Math.max(0, Math.min(duration || target, target)));
  };
  const scrubber = (
    <div key="scrubber" ref={scrubberSlotRef} className="xe_player-bar__scrubber-slot">
      <Scrubber />
    </div>
  );
  const secondaryControls: Array<{
    id: SecondaryToolId;
    label: string;
    control: ReactNode;
  }> = [
    ...(settings.showAutoMixPill
      ? [
          {
            id: 'automix' as const,
            label: 'Auto mix',
            control: (
              <div className="xe_automix-pill-wrap">
                <ChunkBoundary>
                  <Suspense fallback={null}>
                    {auto_mix_drawer_mounted && <AutoMixDrawer hidden={fullscreenOpen || lyricsSidePanelActive} />}
                  </Suspense>
                </ChunkBoundary>
                <button
                  type="button"
                  className={`xe_automix-pill${autoMixEnabled ? ' xe_automix-pill--on' : ''}${
                    autoMixEnabled && autoMixColor ? ` xe_automix-pill--${autoMixColor}` : ''
                  }${autoMixBusy ? ' xe_automix-pill--busy' : ''}${
                    autoMixEnabled && autoMixPhase === 'mixing' ? ' xe_automix-pill--mixing' : ''
                  }`}
                  disabled={!!radio_station}
                  onClick={toggleAutoMix}
                  title={`Auto mix is ${autoMixLabel.toLowerCase()}`}
                  aria-pressed={autoMixEnabled}
                >
                  <AutoMixIcon size={14} />
                  <span
                    className="xe_automix-pill__label"
                    title={`Auto mix is ${autoMixLabel.toLowerCase()}`}
                  >
                    {autoMixLabel}
                  </span>
                </button>
              </div>
            )
          }
        ]
      : []),
    ...(settings.showSleepTimerPill
      ? [
          {
            id: 'sleep' as const,
            label: 'Sleep timer',
            control: <SleepTimerControl />
          }
        ]
      : []),
    ...(lastfm
      ? [
          {
            id: 'lastfm' as const,
            label: 'Last.fm',
            control: (
              <button
                type="button"
                className={`xe_scrobble-pill xe_scrobble-pill--${scrobbleStatus}`}
                onClick={() => update({ scrobbleEnabled: !settings.scrobbleEnabled })}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setScrobbleMenu({ x: e.clientX, y: e.clientY });
                }}
                title={
                  settings.scrobbleEnabled
                    ? `Scrobbling to ${lastfm.username} - click to suspend`
                    : 'Scrobbling is suspended - click to resume'
                }
                aria-pressed={settings.scrobbleEnabled}
              >
                <LastfmIcon size={14} />
                <span className="xe_scrobble-pill__label">
                  {SCROBBLE_STATUS_LABEL[scrobbleStatus]}
                </span>
              </button>
            )
          }
        ]
      : []),
    {
      id: 'autoplay',
      label: 'Auto play',
      control: (
        <button
          type="button"
          className={`xe_icon-btn${settings.autoPlay ? ' xe_icon-btn--active' : ''}`}
          onClick={() => update({ autoPlay: !settings.autoPlay })}
          onContextMenu={(event) => {
            event.preventDefault();
            set_auto_play_menu({ x: event.clientX, y: event.clientY });
          }}
          title={
            settings.autoPlay
              ? `Auto play is on (${AUTO_PLAY_LABELS[settings.autoPlayLevel].toLowerCase()}) - click to turn off`
              : 'Auto play is off - click to keep playing when the queue runs out'
          }
          disabled={!!radio_station}
          aria-label="Toggle auto play"
          aria-pressed={settings.autoPlay}
        >
          <AutoPlayIcon size={16} />
        </button>
      )
    },
    ...(sidePanelAvailable
      ? [
          {
            id: 'side-panel' as const,
            label: 'Side panel',
            control: (
              <button
                type="button"
                className={`xe_icon-btn xe_player-bar__side-panel-toggle${
                  sidePanelOpen ? ' xe_icon-btn--active' : ''
                }`}
                onClick={() => {
                  onToggleSidePanel?.();
                  setSecondaryToolsOpen(false);
                }}
                title={sidePanelOpen ? 'Close side panel' : 'Open side panel'}
                aria-label={sidePanelOpen ? 'Close side panel' : 'Open side panel'}
                aria-expanded={sidePanelOpen}
                aria-controls="xe-side-panel-content"
              >
                <SidePanelIcon size={18} />
              </button>
            )
          }
        ]
      : [])
  ];
  const renderSecondaryControl = ({
    id,
    label,
    control
  }: (typeof secondaryControls)[number]) => (
    <div
      key={id}
      className={`xe_player-bar__secondary-item xe_player-bar__secondary-item--${id}`}
    >
      <span className="xe_player-bar__secondary-label">{label}</span>
      {control}
    </div>
  );

  const cover_art = artworkUrl ? (
    <img src={artworkUrl} alt="" />
  ) : (
    <CoverPlaceholder loading={artwork_loading} size={compact ? 18 : 24} />
  );

  return (
    <>
      <button
        type="button"
        className={`xe_player-handle${collapsed ? ' xe_player-handle--collapsed' : ''}${
          playerAtTop ? ' xe_player-handle--top' : ''
        }${fullscreenOpen ? ' xe_player-handle--fullscreen' : ''}`}
        onClick={() => onCollapsedChange?.(!collapsed)}
        title={collapsed ? 'Show the player' : 'Hide the player'}
        aria-label={collapsed ? 'Show the player' : 'Hide the player'}
        aria-expanded={!collapsed}
      >
        <span className="xe_player-handle__tab">
          <ChevronRightIcon size={14} />
        </span>
      </button>
      <footer
        className={`xe_player-bar${collapsed ? ' xe_player-bar--collapsed' : ''}${
          playerAtTop ? ' xe_player-bar--top' : ''
        }${compact ? ' xe_player-bar--compact' : ''}${
          fullscreenOpen ? ' xe_player-bar--fullscreen' : ''
        }`}
        onContextMenu={(event) => {
          if (event.defaultPrevented) return;
          event.preventDefault();
          set_player_bar_menu({ x: event.clientX, y: event.clientY });
        }}
      >
        <ChunkBoundary reset_key={visualizerOn} on_fail={() => setVisualizerOn(false)}>
          <Suspense fallback={null}>{visualizerOn && <Visualizer analyser={analyser} />}</Suspense>
        </ChunkBoundary>
        <ChunkBoundary>
          <Suspense fallback={null}>{scan_drawer_mounted && <ScanDrawer />}</Suspense>
        </ChunkBoundary>
        <UpdateDrawer />
        <div
          className={`xe_player-bar__now${nowEntering ? ' xe_player-bar__now--entering' : ''}`}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) setNowEntering(false);
          }}
        >
          {guess && (
            <span className="xe_player-bar__art">
              {cover_art}
            </span>
          )}
          {(track || radio_station) && !guess && (
            <button
              type="button"
              className={`xe_player-bar__art xe_player-bar__art--button${
                fullscreenOpen ? ' xe_player-bar__art--hidden' : ''
              }`}
              onClick={onToggleFullscreen}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (artworkUrl) startTransition(() => set_cover_open(true));
              }}
              title={`Open fullscreen player${artworkUrl ? ' (right-click to enlarge cover)' : ''}`}
              aria-label="Open fullscreen player"
            >
              {cover_art}
            </button>
          )}
          <div className="xe_player-bar__titles">
            {radio_station && (
              <>
                <ScrollingText
                  text={radio_station.name}
                  className="xe_player-bar__title"
                  title="Open station (right-click for options)"
                  onClick={open_radio_station}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    set_radio_menu({ x: event.clientX, y: event.clientY });
                  }}
                />
                {!compact && (
                  <ScrollingText text={radio_details(radio_station)} className="xe_player-bar__subtitle" />
                )}
                {radio_connecting && !compact ? (
                  <span className="xe_player-bar__subtitle" role="status"><Spinner size={12} /> Connecting, one moment...</span>
                ) : isPlaying || compact ? (
                  <ScrollingText
                    text="Live radio"
                    className="xe_player-bar__subtitle"
                    title="Go to radio"
                    onClick={() => {
                      if (fullscreenOpen) onToggleFullscreen?.();
                      navigate('/radio');
                    }}
                  />
                ) : (
                  <span className="xe_player-bar__subtitle" role="status">Radio stopped</span>
                )}
                {loadError && <span className="xe_player-bar__error" role="alert">{loadError}</span>}
              </>
            )}
            {guess && (
              <>
                <ScrollingText text={guess.title ?? 'Guess the song...'} className="xe_player-bar__title" />
                {guess.artist && (
                  <ScrollingText
                    text={compact ? `by ${guess.artist}${guess.album ? ` on ${guess.album}` : ''}` : guess.artist}
                    className="xe_player-bar__subtitle"
                  />
                )}
                {guess.album && !compact && (
                  <ScrollingText text={guess.album} className="xe_player-bar__subtitle xe_player-bar__album" />
                )}
              </>
            )}
            {track && (
              <>
                <div className="xe_player-bar__title-row">
                  <ScrollingText
                    text={track.title}
                    className="xe_player-bar__title"
                    title={fieldTooltip('title')}
                    onClick={() => handleFieldClick('title')}
                    onContextMenu={(e) => handleFieldContextMenu(e, 'title')}
                  />
                  <ExplicitBadge trackId={track.id} />
                  {lastfm && settings.lastfmLovedTracks && (
                    loveLoading ? (
                      <span className="xe_player-bar__love-loading" role="status" aria-label="Loading loved status">
                        <Spinner size={14} />
                      </span>
                    ) : loveKnown && (
                      <button
                        type="button"
                        className={`xe_icon-btn xe_player-bar__love${trackLoved ? ' xe_player-bar__love--active' : ''}`}
                        onClick={toggleTrackLoved}
                        disabled={loveSaving}
                        title={trackLoved ? 'Remove from loved tracks on Last.fm' : 'Add to loved tracks on Last.fm'}
                        aria-label={trackLoved ? 'Remove from loved tracks on Last.fm' : 'Add to loved tracks on Last.fm'}
                        aria-pressed={trackLoved}
                      >
                        <HeartIcon size={14} filled={trackLoved} />
                      </button>
                    )
                  )}
                </div>
                {compact ? (
                  <ScrollingText
                    key={compact_detail_text}
                    text={playlist_source ? 'from ' : 'by '}
                    suffix={
                      playlist_source ? (
                        <>
                          <span
                            role="button"
                            tabIndex={0}
                            className="xe_player-bar__playlist-name xe_player-bar__detail-link"
                            title={`Go to "${playlist_source.name}"`}
                            onClick={(event) => {
                              event.stopPropagation();
                              open_playlist_source();
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.stopPropagation();
                                open_playlist_source();
                              }
                            }}
                          >
                            {playlist_source.name}
                          </span>
                          {' by '}
                          {compact_detail_link('artist', displayArtist(track))}
                          {' on '}
                          {compact_detail_link('album', track.album)}
                        </>
                      ) : (
                        <>
                          {compact_detail_link('artist', displayArtist(track))}
                          {' on '}
                          {compact_detail_link('album', track.album)}
                        </>
                      )
                    }
                    className="xe_player-bar__subtitle"
                  />
                ) : (
                  <>
                    <ScrollingText
                      text={track.artist}
                      className="xe_player-bar__subtitle"
                      title={fieldTooltip('artist')}
                      onClick={() => handleFieldClick('artist')}
                      onContextMenu={(e) => handleFieldContextMenu(e, 'artist')}
                    />
                    {playlist_source ? (
                      <ScrollingText
                        text={playlist_detail_is_album ? track.album : 'from '}
                        suffix={
                          playlist_detail_is_album ? undefined : (
                            <span className="xe_player-bar__playlist-name">{playlist_source.name}</span>
                          )
                        }
                        className={`xe_player-bar__subtitle xe_player-bar__album${
                          playlist_detail_fading ? ' xe_player-bar__album--fading' : ''
                        }`}
                        title={
                          playlist_detail_is_album
                            ? fieldTooltip('album')
                            : `Go to "${playlist_source.name}"`
                        }
                        onClick={() =>
                          playlist_detail_is_album ? handleFieldClick('album') : open_playlist_source()
                        }
                        onContextMenu={
                          playlist_detail_is_album
                            ? (e) => handleFieldContextMenu(e, 'album')
                            : undefined
                        }
                        onMouseEnter={() => set_playlist_detail_hovered(true)}
                        onMouseLeave={() => set_playlist_detail_hovered(false)}
                      />
                    ) : (
                      <ScrollingText
                        text={track.album}
                        className="xe_player-bar__subtitle xe_player-bar__album"
                        title={fieldTooltip('album')}
                        onClick={() => handleFieldClick('album')}
                        onContextMenu={(e) => handleFieldContextMenu(e, 'album')}
                      />
                    )}
                  </>
                )}
                {loadError && <span className="xe_player-bar__error">{loadError}</span>}
              </>
            )}
            {!track && remoteLocked && (
              <span className="xe_player-bar__error">{REMOTE_LOCK_MESSAGE}</span>
            )}
          </div>
        </div>

        <div className="xe_player-bar__center">
          {settings.playerBarSliderPosition === 'above' && scrubber}
          <div className="xe_player-bar__controls">
            <button
              type="button"
              className="xe_icon-btn"
              onClick={() => jump(-10)}
              title="Back 10 seconds"
              disabled={!track}
            >
              <Rewind10Icon size={18} />
            </button>
            <button
              type="button"
              className={`xe_icon-btn${shuffled ? ' xe_icon-btn--active' : ''}`}
              onClick={toggleShuffle}
              title={shuffled ? 'Restore original order' : 'Enable shuffle'}
              disabled={!track}
            >
              <ShuffleIcon size={18} />
            </button>
            <button type="button" className="xe_icon-btn" onClick={prev} title="Previous" disabled={!track}>
              <PrevIcon size={20} />
            </button>
            <button
              type="button"
              className="xe_icon-btn xe_icon-btn--primary"
              onClick={togglePlay}
              title={radio_station && (isPlaying || radio_connecting) ? 'Stop radio' : isPlaying ? 'Pause' : 'Play'}
              aria-label={radio_station && (isPlaying || radio_connecting) ? 'Stop radio' : isPlaying ? 'Pause' : 'Play'}
              disabled={remoteLocked || (guess ? !guess.listening : !track && !radio_station)}
            >
              {isPlaying ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
            </button>
            <button type="button" className="xe_icon-btn" onClick={next} title="Next" disabled={!track}>
              <NextIcon size={20} />
            </button>
            <button
              type="button"
              className={`xe_icon-btn${repeatMode !== 'off' ? ' xe_icon-btn--active' : ''}`}
              onClick={cycleRepeat}
              title={
                repeatMode === 'off'
                  ? 'Repeat queue'
                  : repeatMode === 'all'
                    ? 'Repeat current track'
                    : 'Repeat off'
              }
              disabled={!track}
            >
              {repeatMode === 'one' ? <RepeatOneIcon size={18} /> : <RepeatIcon size={18} />}
            </button>
            <button
              type="button"
              className="xe_icon-btn"
              onClick={() => jump(10)}
              title="Forward 10 seconds"
              disabled={!track}
            >
              <Forward10Icon size={18} />
            </button>
          </div>
          {settings.playerBarSliderPosition === 'below' && scrubber}
        </div>

        <div className="xe_player-bar__volume" ref={volumeControlsRef}>
          <div className="xe_player-bar__secondary-tools" ref={secondaryToolsRef} inert={!!guess}>
            <div className="xe_player-bar__secondary-inline">
              {secondaryControls
                .filter(({ id }) => !collapsedTools.has(id))
                .map(renderSecondaryControl)}
            </div>
            {hasCollapsedTools && (
              <>
                <button
                  type="button"
                  className={`xe_icon-btn xe_player-bar__secondary-tools-toggle${
                    secondaryToolsOpen ? ' xe_icon-btn--active' : ''
                  }`}
                  onClick={() => setSecondaryToolsOpen((open) => !open)}
                  title={secondaryToolsOpen ? 'Close player controls' : 'More player controls'}
                  aria-label={secondaryToolsOpen ? 'Close player controls' : 'More player controls'}
                  aria-haspopup="true"
                  aria-expanded={secondaryToolsOpen}
                  aria-controls="xe-player-secondary-tools"
                >
                  <MoreIcon size={18} />
                </button>
                <div
                  id="xe-player-secondary-tools"
                  className={`xe_player-bar__secondary-menu${
                    secondaryToolsOpen ? ' xe_player-bar__secondary-menu--open' : ''
                  }`}
                  aria-label="More player controls"
                >
                  {secondaryControls
                    .filter(({ id }) => collapsedTools.has(id))
                    .map(renderSecondaryControl)}
                </div>
              </>
            )}
          </div>
          <button
            type="button"
            className={`xe_icon-btn xe_player-bar__visualizer-toggle${
              visualizerOn ? ' xe_icon-btn--active' : ''
            }`}
            onClick={toggleVisualizer}
            title={visualizerOn ? 'Hide visualizer' : 'Show visualizer'}
            aria-pressed={visualizerOn}
          >
            <VisualizerIcon size={16} />
          </button>
          <button
            type="button"
            className="xe_player-bar__volume-label"
            onClick={toggleMute}
            aria-label={volume > 0 ? `Mute volume, currently ${Math.round(volume * 100)}%` : 'Restore volume'}
            title={volume > 0 ? 'Mute' : 'Restore volume'}
          >
            <VolumeIcon size={18} level={volumeLevel} />
          </button>
          <div
            className={`xe_player-bar__volume-slider-wrap${
              boosted ? ` xe_player-bar__volume-slider-wrap--boost-${boostTier}` : ''
            }`}
            data-tooltip={`${Math.round(volume * 100)}%${boosted ? ' (BOOST)' : ''}`}
            onContextMenu={(e) => {
              e.preventDefault();
              setVolume(1);
            }}
          >
            <Slider
              value={volume}
              max={MAX_VOLUME}
              markAt={1}
              onChange={setVolume}
              wheelStep={0.05}
              ariaLabel="Volume (drag past 100% to boost, up to 150%)"
              className={`xe_player-bar__volume-slider${boosted ? ` xe_player-bar__volume-slider--boost-${boostTier}` : ''}`}
            />
          </div>
        </div>
      </footer>
      {player_bar_menu && (
        <ContextMenu
          x={player_bar_menu.x}
          y={player_bar_menu.y}
          items={player_bar_menu_items}
          onClose={() => set_player_bar_menu(null)}
        />
      )}
      {radio_menu && radio_station && (
        <ContextMenu
          x={radio_menu.x}
          y={radio_menu.y}
          items={radio_station_menu_items(radio_station, {
            playing: isPlaying || radio_connecting,
            search_engine: settings.searchEngine,
            custom_search_url: settings.customSearchUrl,
            on_open: open_radio_station,
            on_play: () => (isPlaying || radio_connecting ? togglePlay() : play_radio(radio_station))
          })}
          onClose={() => set_radio_menu(null)}
        />
      )}
      {scrobbleMenu && lastfm && (
        <ContextMenu
          x={scrobbleMenu.x}
          y={scrobbleMenu.y}
          items={scrobbleMenuItems}
          onClose={() => setScrobbleMenu(null)}
        />
      )}
      {auto_play_menu && (
        <ContextMenu
          x={auto_play_menu.x}
          y={auto_play_menu.y}
          items={auto_play_menu_items}
          onClose={() => set_auto_play_menu(null)}
        />
      )}
      {field_context_menu && (
        <ContextMenu
          x={field_context_menu.x}
          y={field_context_menu.y}
          items={player_field_menu_items()}
          onClose={() => set_field_context_menu(null)}
        />
      )}
      <ChunkBoundary reset_key={cover_open} on_fail={() => set_cover_open(false)}>
        <Suspense fallback={null}>
          {cover_open && artworkUrl && (
            <CoverModal
              src={artworkUrl}
              alt={track ? `${track.title} cover` : `${radio_station?.name ?? 'Station'} cover`}
              onClose={() => set_cover_open(false)}
            />
          )}
        </Suspense>
      </ChunkBoundary>
      <Suspense fallback={null}>{track_cover_modal}</Suspense>
    </>
  );
}
