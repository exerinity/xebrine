import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { usePlayer } from '../context/player';
import { useLibrary } from '../context/library_context';
import { useRemote } from '../context/remote_context';
import { useSettings } from '../context/settings_context';
import { use_force_offline } from '../hooks/online_status';
import { AUTO_PLAY_LABELS, AUTO_PLAY_LEVELS } from '../queue/auto_play';
import { clamp } from '../utils/format';
import { FS_BG_PRESETS, THEMES } from '../utils/themes';
import { clearCoverCache } from '../management/covers';
import { toast } from '../utils/toast';
import { ENGINE_GROUPS, engineKind, SEARCH_ENGINES } from '../utils/search_engine';
import { set_force_offline } from '../utils/online_status';
import { remoteThinBase } from '../utils/remote_thin';
import {
  DiscIcon,
  FullscreenIcon,
  HomeIcon,
  LastfmMarkIcon,
  PlaylistIcon,
  LogoIcon,
  LyricsIcon,
  NoteIcon,
  PersonIcon,
  QueueIcon,
  ExternalLinkIcon,
  RadioIcon,
  RadioPopularIcon,
  RadioGenresIcon,
  RadioCountriesIcon,
  RefreshIcon,
  RemoteIcon,
  SearchIcon,
  SettingsIcon,
  ShuffleIcon,
  ToysIcon,
  TrashIcon
} from './icons';

const CONTEXT_MENU_ICON = 16;
import { ContextMenu, type ContextMenuItem } from './context_menu';
import { SETTINGS_SECTIONS, settingsSectionPath } from '../pages/settings_sections';

export const NAV_LINKS = [
  { path: '/', label: 'Home', icon: HomeIcon },
  { path: '/search', label: 'Search', icon: SearchIcon },
  { path: '/library', label: 'Library', icon: NoteIcon },
  { path: '/artists', label: 'Artists', icon: PersonIcon },
  { path: '/albums', label: 'Albums', icon: DiscIcon },
  { path: '/playlists', label: 'Playlists', icon: PlaylistIcon },
  { path: '/queue', label: 'Queue', icon: QueueIcon },
  { path: '/lyrics', label: 'Lyrics', icon: LyricsIcon },
  { path: '/lastfm', label: 'Last.fm', icon: LastfmMarkIcon },
  { path: '/toys', label: 'Toys', icon: ToysIcon },
  { path: '/remote', label: 'Remote', icon: RemoteIcon },
  { path: '/radio', label: 'Radio', icon: RadioIcon },
  { path: '/settings', label: 'Settings', icon: SettingsIcon }
];

export const RADIO_NAV_LINKS = [
  { path: '/radio/popular', label: 'Popular', icon: RadioPopularIcon },
  { path: '/radio/genres', label: 'Genres', icon: RadioGenresIcon },
  { path: '/radio/countries', label: 'Countries', icon: RadioCountriesIcon }
];

const WIDTH_KEY = 'xebrine.navWidth';
const MIN_WIDTH = 56;
const MAX_WIDTH = 420;
const DEFAULT_WIDTH = 200;
const COLLAPSE_AT = 124;
const RAIL_WIDTH = 62;
const SMALL_SCREEN = 560;
function loadWidth(): number {
  const raw = localStorage.getItem(WIDTH_KEY);
  const n = raw ? parseFloat(raw) : NaN;
  return Number.isFinite(n) ? clamp(n, MIN_WIDTH, MAX_WIDTH) : DEFAULT_WIDTH;
}

interface NavHighlightProps {
  hovered_path: string | null;
  pathname: string;
}

function NavHighlight({ hovered_path, pathname }: NavHighlightProps) {
  const highlight_ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const highlight = highlight_ref.current;
    const links = highlight?.parentElement;
    if (!links || !highlight) return;
    const target = hovered_path === null ? '[aria-current="page"]' : `[data-nav-path="${hovered_path}"]`;
    const item = Array.from(links.querySelectorAll<HTMLElement>('.xe_nav__item--visible')).find(
      (element) => element.matches(target) || element.querySelector(target)
    );
    if (!item) {
      highlight.classList.remove('xe_nav__highlight--visible', 'xe_nav__highlight--ready');
      return;
    }

    const place = () => {
      highlight.style.height = `${item.offsetHeight}px`;
      highlight.style.transform = `translate3d(0, ${item.offsetTop}px, 0)`;
    };
    highlight.classList.toggle(
      'xe_nav__highlight--ready',
      highlight.classList.contains('xe_nav__highlight--visible')
    );
    place();
    highlight.classList.add('xe_nav__highlight--visible');

    const observer = new ResizeObserver(place);
    links.querySelectorAll('.xe_nav__item').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [hovered_path, pathname]);

  return <div ref={highlight_ref} className="xe_nav__highlight" aria-hidden="true" />;
}

interface SidebarProps {
  onOpenFullscreen?: () => void;
  page_key_cursor_path?: string | null;
}

export function Sidebar({ onOpenFullscreen, page_key_cursor_path }: SidebarProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { queue, current, radio_station, autoMixEnabled, toggleAutoMix, shuffled, toggleShuffle, jumbleQueue, clearQueue, clearOthers } = usePlayer();
  const { folders, scanning, rescanFolder, scanNewFiles } = useLibrary();
  const { settings, update } = useSettings();
  const forceOffline = use_force_offline();
  const remote = useRemote();
  const remoteWaiting = remote.pending.length;
  const hasRemoteStatus = remoteWaiting > 0 || remote.phase === 'live' || remote.phase === 'connecting';
  const [navWidth, setNavWidth] = useState(loadWidth);
  const navWidthRef = useRef(navWidth);
  navWidthRef.current = navWidth;
  const [smallScreen, setSmallScreen] = useState(
    () => window.matchMedia(`(max-width: ${SMALL_SCREEN}px)`).matches
  );
  const [settingsMenu, setSettingsMenu] = useState<{ x: number; y: number } | null>(null);
  const [queueMenu, setQueueMenu] = useState<{ x: number; y: number } | null>(null);
  const [remoteMenu, setRemoteMenu] = useState<{ x: number; y: number } | null>(null);
  const [fullscreen_menu, set_fullscreen_menu] = useState<{ x: number; y: number } | null>(null);
  const has_fullscreen = Boolean(current || radio_station);
  const [fullscreen_mounted, set_fullscreen_mounted] = useState(has_fullscreen);
  const [nav_transition, set_nav_transition] = useState<'entering' | 'leaving' | null>(null);
  const [hovered_path, set_hovered_path] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${SMALL_SCREEN}px)`);
    const onChange = () => setSmallScreen(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (has_fullscreen) set_fullscreen_mounted(true);
  }, [has_fullscreen]);

  useEffect(() => set_hovered_path(null), [pathname]);

  const collapsed = smallScreen || navWidth <= COLLAPSE_AT;
  const width = smallScreen ? RAIL_WIDTH : navWidth;
  const radio_mode = pathname === '/radio' || pathname.startsWith('/radio/');
  const previous_radio_mode = useRef(radio_mode);
  const common_links = NAV_LINKS.filter(link =>
    ['/', '/search', '/remote', '/radio', '/settings'].includes(link.path)
  );
  const regular_radio_replacements = NAV_LINKS.filter(link =>
    ['/library', '/artists', '/albums', '/playlists', '/queue', '/lyrics', '/lastfm', '/toys'].includes(link.path)
  );
  const nav_links = [
    ...common_links.slice(0, 2),
    ...RADIO_NAV_LINKS,
    ...regular_radio_replacements,
    ...common_links.slice(2)
  ];

  useEffect(() => {
    if (previous_radio_mode.current === radio_mode) return;
    previous_radio_mode.current = radio_mode;
    set_nav_transition(radio_mode ? 'entering' : 'leaving');
    const timeout = window.setTimeout(() => set_nav_transition(null), 260);
    return () => window.clearTimeout(timeout);
  }, [radio_mode]);

  const startResize = (e: PointerEvent<HTMLDivElement>) => {
    if (smallScreen || e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = navWidthRef.current;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    const onMove = (ev: globalThis.PointerEvent) => {
      setNavWidth(clamp(startWidth + (ev.clientX - startX), MIN_WIDTH, MAX_WIDTH));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      try {
        localStorage.setItem(WIDTH_KEY, String(navWidthRef.current));
      } catch {
        null;
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const resetWidth = (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setNavWidth(DEFAULT_WIDTH);
    try {
      localStorage.setItem(WIDTH_KEY, String(DEFAULT_WIDTH));
    } catch {
      null;
    }
  };

  const set_notifications = async (enabled: boolean) => {
    if (enabled && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    update({ notifications: enabled });
  };

  const main_preferences_menu: ContextMenuItem[] = [
    {
      label: 'Context menu search engine',
      submenu: [
        ...ENGINE_GROUPS.map((group) => ({
          label: group.label,
          submenu: SEARCH_ENGINES.filter((engine) => engineKind(engine.id) === group.kind).map(
            (engine) => ({
              label: engine.label,
              checked: settings.searchEngine === engine.id,
              onSelect: () => update({ searchEngine: engine.id })
            })
          )
        })),
        {
          label: 'Custom',
          checked: settings.searchEngine === 'custom',
          onSelect: () => update({ searchEngine: 'custom' })
        }
      ]
    },
    {
      label: 'Page keys navigation',
      submenu: [
        {
          label: 'Disabled',
          checked: settings.pageKeyMode === 'off',
          onSelect: () => update({ pageKeyMode: 'off' })
        },
        {
          label: 'Shift',
          checked: settings.pageKeyMode === 'shift',
          onSelect: () => update({ pageKeyMode: 'shift' })
        },
        {
          label: 'Enabled',
          checked: settings.pageKeyMode === 'page',
          onSelect: () => update({ pageKeyMode: 'page' })
        }
      ]
    },
    {
      label: 'Track notifications',
      checked: settings.notifications,
      onSelect: () => void set_notifications(!settings.notifications)
    },
    {
      label: 'Sound effects',
      checked: settings.soundEffects,
      onSelect: () => update({ soundEffects: !settings.soundEffects })
    },
    {
      label: 'Prevent exit',
      checked: settings.preventExit,
      onSelect: () => update({ preventExit: !settings.preventExit })
    }
  ];

  const lyrics_menu: ContextMenuItem[] = [
    {
      label: 'Lyrics source',
      submenu: [
        {
          label: 'LRCLIB',
          checked: settings.lyricsSource === 'lrclib',
          onSelect: () => update({ lyricsSource: 'lrclib' })
        },
        {
          label: 'Unison',
          checked: settings.lyricsSource === 'unison',
          onSelect: () => update({ lyricsSource: 'unison' })
        }
      ]
    },
    {
      label: 'Match',
      submenu: [
        {
          label: 'Strict',
          checked: settings.lyricsMode === 'strict',
          onSelect: () => update({ lyricsMode: 'strict' })
        },
        {
          label: 'Lax',
          checked: settings.lyricsMode === 'lax',
          onSelect: () => update({ lyricsMode: 'lax' })
        }
      ]
    },
    {
      label: 'Avoid word-by-word',
      checked: settings.lyricsAvoidWbw,
      onSelect: () => update({ lyricsAvoidWbw: !settings.lyricsAvoidWbw })
    },
    {
      label: 'Try other on 404',
      checked: settings.lyricsTryOtherOnNotFound,
      onSelect: () => update({ lyricsTryOtherOnNotFound: !settings.lyricsTryOtherOnNotFound })
    }
  ];

  const appearance_menu: ContextMenuItem[] = [
    {
      label: 'Theme',
      submenu: THEMES.map((theme) => ({
        label: theme.label,
        checked: settings.theme === theme.id,
        onSelect: () => update({ theme: theme.id })
      }))
    },
    {
      label: 'Page background',
      submenu: [
        {
          label: 'Page icon',
          checked: settings.backgroundIcon === 'page',
          onSelect: () => update({ backgroundIcon: 'page' })
        },
        {
          label: 'Cover art',
          checked: settings.backgroundIcon === 'cover',
          onSelect: () => update({ backgroundIcon: 'cover' })
        },
        {
          label: 'Xebrine icon',
          checked: settings.backgroundIcon === 'xebrine',
          onSelect: () => update({ backgroundIcon: 'xebrine' })
        },
        {
          label: 'Off',
          checked: settings.backgroundIcon === 'off',
          onSelect: () => update({ backgroundIcon: 'off' })
        }
      ]
    },
    {
      label: 'Player bar',
      submenu: [
        {
          label: 'Position',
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
          label: 'Width',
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
          label: 'Slider',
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
          label: 'Slider style',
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
        },
        {
          label: 'Layout',
          submenu: [
            {
              label: 'Comfortable',
              checked: settings.playerBarLayout === 'comfortable',
              onSelect: () => update({ playerBarLayout: 'comfortable' })
            },
            {
              label: 'Compact',
              checked: settings.playerBarLayout === 'compact',
              onSelect: () => update({ playerBarLayout: 'compact' })
            },
            {
              label: 'Beside side panel',
              checked: settings.playerBarAsideIncludesSidePanel,
              onSelect: () =>
                update({ playerBarAsideIncludesSidePanel: !settings.playerBarAsideIncludesSidePanel })
            }
          ]
        },
        {
          label: 'Pills',
          submenu: [
            {
              label: 'Auto mix',
              checked: settings.showAutoMixPill,
              onSelect: () => update({ showAutoMixPill: !settings.showAutoMixPill })
            },
            {
              label: 'Sleep timer',
              checked: settings.showSleepTimerPill,
              onSelect: () => update({ showSleepTimerPill: !settings.showSleepTimerPill })
            }
          ]
        }
      ]
    },
    {
      label: 'Toasts',
      submenu: [
        {
          label: 'Position',
          submenu: [
            {
              label: 'Top',
              checked: settings.toastSide === 'top',
              onSelect: () => update({ toastSide: 'top' })
            },
            {
              label: 'Bottom',
              checked: settings.toastSide === 'bottom',
              onSelect: () => update({ toastSide: 'bottom' })
            }
          ]
        },
        {
          label: 'Alignment',
          submenu: [
            {
              label: 'Left',
              checked: settings.toastAlignment === 'left',
              onSelect: () => update({ toastAlignment: 'left' })
            },
            {
              label: 'Middle',
              checked: settings.toastAlignment === 'middle',
              onSelect: () => update({ toastAlignment: 'middle' })
            },
            {
              label: 'Right',
              checked: settings.toastAlignment === 'right',
              onSelect: () => update({ toastAlignment: 'right' })
            }
          ]
        }
      ]
    },
    {
      label: 'Fullscreen player',
      submenu: [
        {
          label: 'Style',
          submenu: [
            {
              label: 'Maximal',
              checked: settings.fsPlayerStyle === 'maximal',
              onSelect: () => update({ fsPlayerStyle: 'maximal' })
            },
            {
              label: 'Minimal',
              checked: settings.fsPlayerStyle === 'minimal',
              onSelect: () => update({ fsPlayerStyle: 'minimal' })
            }
          ]
        },
        {
          label: 'Background',
          submenu: FS_BG_PRESETS.map((preset) => ({
            label: preset.label,
            checked: settings.fsBlur === preset.blur && settings.fsSaturate === preset.saturate,
            onSelect: () => update({ fsBlur: preset.blur, fsSaturate: preset.saturate })
          }))
        },
        {
          label: 'Movement',
          submenu: [
            {
              label: 'None',
              checked: settings.fsMovement === 'none',
              onSelect: () => update({ fsMovement: 'none' })
            },
            {
              label: 'Ken Burns',
              checked: settings.fsMovement === 'ken_burns',
              onSelect: () => update({ fsMovement: 'ken_burns' })
            },
            {
              label: 'Rotation',
              checked: settings.fsMovement === 'rotation',
              onSelect: () => update({ fsMovement: 'rotation', fsRotationSpeed: settings.fsRotationSpeed || 1 })
            },
            {
              label: 'Rotate with duration',
              checked: settings.fsMovement === 'duration',
              onSelect: () => update({ fsMovement: 'duration' })
            }
          ]
        }
      ]
    },
    {
      label: 'Active lyrics',
      submenu: [
        {
          label: 'White',
          checked: settings.lyricsColor === 'white',
          onSelect: () => update({ lyricsColor: 'white' })
        },
        {
          label: 'Accent',
          checked: settings.lyricsColor === 'accent',
          onSelect: () => update({ lyricsColor: 'accent' })
        }
      ]
    }
  ];

  const playback_menu: ContextMenuItem[] = [
    {
      label: 'Auto play',
      submenu: [
        {
          label: 'Enabled',
          checked: settings.autoPlay,
          onSelect: () => update({ autoPlay: !settings.autoPlay })
        },
        ...AUTO_PLAY_LEVELS.map((level) => ({
          label: AUTO_PLAY_LABELS[level],
          checked: settings.autoPlayLevel === level,
          onSelect: () => update({ autoPlayLevel: level })
        }))
      ]
    },
    {
      label: 'Auto mix',
      checked: autoMixEnabled,
      onSelect: toggleAutoMix
    },
    {
      label: 'Equalizer',
      checked: settings.eqEnabled,
      onSelect: () => update({ eqEnabled: !settings.eqEnabled })
    }
  ];

  const accessibility_menu: ContextMenuItem[] = [
    {
      label: 'Reduced motion',
      checked: settings.reducedMotion,
      onSelect: () => update({ reducedMotion: !settings.reducedMotion })
    },
    {
      label: 'Disable transparency effects',
      checked: settings.disableTransparencyEffects,
      onSelect: () => update({ disableTransparencyEffects: !settings.disableTransparencyEffects })
    },
    {
      label: 'Announce song changes',
      checked: settings.announceTrackChanges,
      onSelect: () => update({ announceTrackChanges: !settings.announceTrackChanges })
    }
  ];

  const scan_for_new_files = async () => {
    if (scanning !== null) return;
    for (const folder of folders) await scanNewFiles(folder.id);
  };

  const rescan_library = async () => {
    if (scanning !== null) return;
    for (const folder of folders) await rescanFolder(folder.id);
  };

  const miscellaneous_menu: ContextMenuItem[] = [
    {
      label: 'Tag explicit songs',
      checked: settings.tagExplicitSongs,
      onSelect: () => update({ tagExplicitSongs: !settings.tagExplicitSongs })
    }
  ];

  const purge_covers = async () => {
    try {
      await clearCoverCache();
      toast.success('Cleared');
    } catch {
      toast.error('Could not clear the cover art cache');
    }
  };

  const library_menu: ContextMenuItem[] = [
    {
      label: 'Scan for new files',
      onSelect: () => void scan_for_new_files()
    },
    {
      label: 'Rescan',
      onSelect: () => void rescan_library()
    },
    {
      label: 'Purge cover cache',
      onSelect: () => void purge_covers()
    }
  ];

  return (
    <nav className={`xe_nav${collapsed ? ' xe_nav--collapsed' : ''}`} style={{ width }}>
      <div className="xe_nav__brand">
        <NavLink
          to="/about"
          className={({ isActive }) => `xe_nav__logo${isActive ? ' xe_nav__logo--active' : ''}`}
          title="About Xebrine"
          draggable={false}
        >
          <span className="xe_nav__logo-mark" aria-hidden="true">
            <LogoIcon size={22} />
          </span>
          {!collapsed && <span className="xe_nav__logo-wordmark">Xebrine</span>}
        </NavLink>
      </div>
      <div className="xe_nav__links" onPointerLeave={() => set_hovered_path(null)}>
        <NavHighlight hovered_path={hovered_path} pathname={pathname} />
        {nav_links.map((link) => {
          const radio_link = RADIO_NAV_LINKS.some(item => item.path === link.path);
          const visible = radio_link ? radio_mode : !radio_mode || common_links.includes(link);
          const swapping_link = radio_link || regular_radio_replacements.includes(link);
          const animate_in =
            swapping_link &&
            ((nav_transition === 'entering' && radio_link) ||
              (nav_transition === 'leaving' && !radio_link));
          const animate_out =
            swapping_link &&
            ((nav_transition === 'leaving' && radio_link) ||
              (nav_transition === 'entering' && !radio_link));
          const to = link.path === '/search' && radio_mode ? '/radio/search' : link.path;
          return (
            <div
              key={link.path}
              className={`xe_nav__item${visible ? ' xe_nav__item--visible' : ''}${animate_in ? ' xe_nav__item--animate-in' : ''}${animate_out ? ' xe_nav__item--animate-out' : ''}`}
              data-nav-path={link.path}
              aria-hidden={!visible}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') set_hovered_path(link.path);
              }}
            >
              <NavLink
                to={to}
                end={radio_link || link.path === '/radio' || (link.path === '/search' && radio_mode)}
                className={({ isActive }) =>
                  `xe_nav__link${isActive ? ' xe_nav__link--active' : ''}${page_key_cursor_path === to ? ' xe_nav__link--cursor' : ''}`
                }
                tabIndex={visible ? undefined : -1}
                title={
                  link.path === '/remote' && hasRemoteStatus
                    ? remoteWaiting > 0
                      ? `${remoteWaiting} device${remoteWaiting === 1 ? '' : 's'} waiting for approval`
                      : `Remote session running (${remote.controllers.length} connected)`
                    : collapsed
                      ? link.label
                      : undefined
                }
                draggable={false}
                onContextMenu={(event) => {
                  if (link.path === '/remote') {
                    event.preventDefault();
                    setRemoteMenu({ x: event.clientX, y: event.clientY });
                    return;
                  }
                  if (link.path === '/queue') {
                    event.preventDefault();
                    setQueueMenu({ x: event.clientX, y: event.clientY });
                    return;
                  }
                  if (link.path !== '/settings') return;
                  event.preventDefault();
                  setSettingsMenu({ x: event.clientX, y: event.clientY });
                }}
              >
                <span className="xe_nav__link-content">
                  <link.icon size={16} />
                  {!collapsed && link.label}
                </span>
                {link.path === '/queue' &&
                  queue.length > 0 &&
                  (collapsed ? (
                    <span className="xe_nav__dot" />
                  ) : (
                    <span className="xe_nav__badge">{queue.length}</span>
                  ))}
                {link.path === '/remote' &&
                  hasRemoteStatus &&
                  (collapsed ? (
                    <span className="xe_nav__dot" />
                  ) : (
                    <span className="xe_nav__badge">
                      {remoteWaiting > 0 ? remoteWaiting : remote.controllers.length || '!'}
                    </span>
                  ))}
              </NavLink>
            </div>
          );
        })}
      </div>
      {fullscreen_mounted && (
        <div className="xe_nav__fullscreen-slot">
          <button
            type="button"
            className={`xe_nav__link xe_nav__fullscreen${has_fullscreen ? ' xe_nav__fullscreen--visible' : ''}`}
            disabled={!has_fullscreen}
            tabIndex={has_fullscreen ? undefined : -1}
            aria-hidden={!has_fullscreen}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && !has_fullscreen) {
                set_fullscreen_mounted(false);
              }
            }}
            onClick={onOpenFullscreen}
            onContextMenu={(event) => {
              event.preventDefault();
              set_fullscreen_menu({ x: event.clientX, y: event.clientY });
            }}
            title="Open fullscreen player"
            aria-label="Open fullscreen player"
          >
            <span className="xe_nav__link-content">
              <FullscreenIcon size={16} />
              {!collapsed && 'Fullscreen'}
            </span>
          </button>
        </div>
      )}
      {!smallScreen && (
        <div
          className="xe_nav__resize"
          onPointerDown={startResize}
          onContextMenu={resetWidth}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          title="Drag to resize, right-click to reset"
        />
      )}
      {settingsMenu && (
        <ContextMenu
          x={settingsMenu.x}
          y={settingsMenu.y}
          items={SETTINGS_SECTIONS.map((section) => ({
            label: section.label,
            icon: <section.icon size={16} />,
            onSelect: () => navigate(settingsSectionPath(section.id)),
            submenu:
              section.id === 'preferences'
                ? main_preferences_menu
                : section.id === 'lyrics'
                  ? lyrics_menu
                : section.id === 'appearance'
                  ? appearance_menu
                  : section.id === 'miscellaneous'
                    ? miscellaneous_menu
                  : section.id === 'kill'
                    ? [
                        {
                          label: 'Allow online',
                          checked: !forceOffline,
                          onSelect: () => set_force_offline(!forceOffline)
                        }
                      ]
                  : section.id === 'library'
                    ? library_menu
                  : section.id === 'playback'
                    ? playback_menu
                    : section.id === 'a11y'
                      ? accessibility_menu
                      : undefined
          }))}
          onClose={() => setSettingsMenu(null)}
        />
      )}
      {queueMenu && (
        <ContextMenu
          x={queueMenu.x}
          y={queueMenu.y}
          items={[
            { label: 'Shuffle', icon: <ShuffleIcon size={CONTEXT_MENU_ICON} />, checked: shuffled, onSelect: toggleShuffle },
            { label: 'Jumble queue', icon: <RefreshIcon size={CONTEXT_MENU_ICON} />, onSelect: jumbleQueue },
            { label: 'Clear others', icon: <TrashIcon size={CONTEXT_MENU_ICON} />, onSelect: clearOthers },
            { label: 'Clear queue', icon: <TrashIcon size={CONTEXT_MENU_ICON} />, onSelect: clearQueue }
          ]}
          onClose={() => setQueueMenu(null)}
        />
      )}
      {remoteMenu && (
        <ContextMenu
          x={remoteMenu.x}
          y={remoteMenu.y}
          items={[
            {
              label: 'Host',
              icon: <RemoteIcon size={CONTEXT_MENU_ICON} />,
              onSelect: () => navigate('/remote?role=host')
            },
            {
              label: 'Control',
              icon: <ExternalLinkIcon size={CONTEXT_MENU_ICON} />,
              onSelect: () => {
                window.open(remoteThinBase(), '_blank', 'noopener,noreferrer');
              }
            }
          ]}
          onClose={() => setRemoteMenu(null)}
        />
      )}
      {fullscreen_menu && (
        <ContextMenu
          x={fullscreen_menu.x}
          y={fullscreen_menu.y}
          items={[
            {
              heading: 'Change fullscreen mode...',
              label: 'Change to maximal player',
              onSelect: () => {
                update({ fsPlayerStyle: 'maximal' });
                onOpenFullscreen?.();
              }
            },
            {
              label: 'Change to minimal player',
              onSelect: () => {
                update({ fsPlayerStyle: 'minimal' });
                onOpenFullscreen?.();
              }
            }
          ]}
          onClose={() => set_fullscreen_menu(null)}
        />
      )}
    </nav>
  );
}
