import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { LrclibMode } from '../api/lrclib';
import { DEFAULT_IGNORE_RULES, normalizeIgnoreRules, type IgnoreRules } from '../utils/ignore_rules';
import {
  EQ_FLAT,
  EQ_INTENSITY_DEFAULT,
  EQ_PREAMP_DEFAULT,
  normalize_bands,
  normalize_intensity,
  normalize_preamp
} from '../audio/eq';
import { KEN_BURNS_DEFAULT_INTENSITY } from '../hooks/ken_burns';
import type { ArtistPronunciation } from '../utils/pronunciation';
import { isThemeId, type ThemeId } from '../utils/themes';
import { isSearchEngineId, type SearchEngineId } from '../utils/search_engine';
import { isPageKeyMode, type PageKeyMode } from '../utils/page_keys';
import { isAutoPlayLevel, type AutoPlayLevel } from '../queue/auto_play';
import { isLastfmCountry } from '../utils/countries';
import {
  DEFAULT_SCROBBLE_IGNORE_RULES,
  normalizeScrobbleIgnoreRules,
  type ScrobbleIgnoreRules,
  type ScrobbleMode
} from '../utils/scrobble_rules';
import {
  DEFAULT_HOME_SECTIONS,
  normalizeHomeSections,
  type HomeSectionId
} from '../utils/home_sections';

export type PlayerBarPosition = 'top' | 'bottom';
export type PlayerBarSidebarPosition = 'below' | 'aside';
export type PlayerBarSliderPosition = 'above' | 'below';
export type PlayerBarSliderStyle = 'waveform' | 'line';
export type PlayerBarLayout ='compact' | 'comfortable';
export type ToastSide = 'top' | 'bottom';
export type ToastAlignment = 'left' | 'middle' | 'right';
export type FullscreenPlayerStyle ='maximal' | 'minimal';
export type FullscreenMinimalPanel = 'lyrics' | 'queue' | 'off';
export type FullscreenMovement ='none' | 'ken_burns' | 'rotation' | 'duration';
export type BackgroundIcon = 'page' | 'cover' | 'xebrine' | 'off';
export type LyricsColor = 'white' | 'accent';
export type LyricsSource = 'lrclib' | 'unison';
export type SidePanelView = 'queue' | 'lyrics';

export interface Settings {
  lyricsSource: LyricsSource;
  lyricsMode: LrclibMode;
  lyricsTryOtherOnNotFound: boolean;
  lyricsAvoidWbw: boolean;
  lyricsPrefetchNext: boolean;
  lyricsShowNext: boolean;
  notifications: boolean;
  preventExit: boolean;
  soundEffects: boolean;
  ignoreRules: IgnoreRules;
  autoMixDuration: number;
  autoPlay: boolean;
  autoPlayLevel: AutoPlayLevel;
  eqEnabled: boolean;
  eqBands: number[];
  eqPreamp: number;
  eqIntensity: number;
  playerBarPosition: PlayerBarPosition;
  playerBarSidebarPosition: PlayerBarSidebarPosition;
  playerBarAsideIncludesSidePanel: boolean;
  playerBarSliderPosition: PlayerBarSliderPosition;
  playerBarSliderStyle: PlayerBarSliderStyle;
  playerBarLayout: PlayerBarLayout;
  showAutoMixPill: boolean;
  showSleepTimerPill: boolean;
  toastSide: ToastSide;
  toastAlignment: ToastAlignment;
  fsPlayerStyle: FullscreenPlayerStyle;
  fsMinimalPanel: FullscreenMinimalPanel;
  lyricsColor: LyricsColor;
  sidePanelOpen: boolean;
  sidePanelView: SidePanelView;
  fsBlur: number;
  fsSaturate: number;
  fsMovement: FullscreenMovement;
  fsKenBurnsIntensity: number;
  fsRotationSpeed: number;
  reducedMotion: boolean;
  disableTransparencyEffects: boolean;
  announceTrackChanges: boolean;
  artistPronunciations: ArtistPronunciation[];
  tagExplicitSongs: boolean;
  theme: ThemeId;
  backgroundIcon: BackgroundIcon;
  searchEngine: SearchEngineId;
  customSearchUrl: string;
  pageKeyMode: PageKeyMode;
  scrobbleEnabled: boolean;
  scrobbleNowPlaying: boolean;
  scrobbleMode: ScrobbleMode;
  scrobbleIgnoreRules: ScrobbleIgnoreRules;
  lastfmLovedTracks: boolean;
  lastfmAmenities: boolean;
  lastfmGeoAmenities: boolean;
  lastfmGeoCountry: string;
  lastfmTrendingLimit: number;
  lastfmGeoHideWorldwideDuplicates: boolean;
  lastfmAmenitiesDisplayLimit: number;
  homeSections: HomeSectionId[];
}

interface SettingsContextValue {
  settings: Settings;
  update(patch: Partial<Settings>): void;
}

const KEY = 'xebrine.settings';

export const DEFAULT_SETTINGS: Settings = {
  lyricsSource: 'lrclib',
  lyricsMode: 'strict',
  lyricsTryOtherOnNotFound: true,
  lyricsAvoidWbw: false,
  lyricsPrefetchNext: false,
  lyricsShowNext: false,
  notifications: false,
  preventExit: true,
  soundEffects: true,
  ignoreRules: DEFAULT_IGNORE_RULES,
  autoMixDuration: 67,
  autoPlay: false,
  autoPlayLevel: 1,
  eqEnabled: false,
  eqBands: [...EQ_FLAT],
  eqPreamp: EQ_PREAMP_DEFAULT,
  eqIntensity: EQ_INTENSITY_DEFAULT,
  playerBarPosition: 'bottom',
  playerBarSidebarPosition: 'below',
  playerBarAsideIncludesSidePanel: false,
  playerBarSliderPosition: 'below',
  playerBarSliderStyle: 'waveform',
  playerBarLayout: 'comfortable',
  showAutoMixPill: true,
  showSleepTimerPill: true,
  toastSide: 'bottom',
  toastAlignment: 'right',
  fsPlayerStyle: 'maximal',
  fsMinimalPanel: 'lyrics',
  lyricsColor: 'accent',
  sidePanelOpen: false,
  sidePanelView: 'queue',
  fsBlur: 0,
  fsSaturate: 1,
  fsMovement: 'ken_burns',
  fsKenBurnsIntensity: KEN_BURNS_DEFAULT_INTENSITY,
  fsRotationSpeed: 0,
  reducedMotion: false,
  disableTransparencyEffects: false,
  announceTrackChanges: false,
  artistPronunciations: [],
  tagExplicitSongs: true,
  theme: 'adaptive',
  backgroundIcon: 'page',
  searchEngine: 'google',
  customSearchUrl: '',
  pageKeyMode: 'off',
  scrobbleEnabled: true,
  scrobbleNowPlaying: true,
  scrobbleMode: 'strict',
  scrobbleIgnoreRules: DEFAULT_SCROBBLE_IGNORE_RULES,
  lastfmLovedTracks: false,
  lastfmAmenities: false,
  lastfmGeoAmenities: false,
  lastfmGeoCountry: '',
  lastfmTrendingLimit: 50,
  lastfmGeoHideWorldwideDuplicates: true,
  lastfmAmenitiesDisplayLimit: 9,
  homeSections: [...DEFAULT_HOME_SECTIONS]
};

function normalizeLastfmTrendingLimit(value: unknown): number {
  const limit = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(limit)) return 50;
  return Math.min(500, Math.max(15, Math.round(limit / 5) * 5));
}

function normalizeLastfmAmenitiesDisplayLimit(value: unknown): number {
  const limit = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(limit)) return 9;
  return Math.min(50, Math.max(1, Math.round(limit)));
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    const stored = raw ? JSON.parse(raw) : {};
    delete stored.playerBarClickAction;
    if (stored.lyricsMode !== 'strict' && stored.lyricsMode !== 'lax') stored.lyricsMode = stored.lrclibMode;
    delete stored.lrclibMode;
    if (!['none', 'ken_burns', 'rotation', 'duration'].includes(stored.fsMovement)) {
      if (stored.fsRotateWithDuration === true) stored.fsMovement = 'duration';
      else if (stored.fsPlayerStyle === 'minimal' && stored.fsMinimalRotationSpeed > 0) stored.fsMovement = 'rotation';
      else if (stored.fsKenBurns === false) stored.fsMovement = 'none';
      else stored.fsMovement = 'ken_burns';
    }
    delete stored.fsKenBurns;
    delete stored.fsRotateWithDuration;
    if (stored.fsRotationSpeed === undefined && stored.fsMinimalRotationSpeed !== undefined) {
      stored.fsRotationSpeed = stored.fsMinimalRotationSpeed;
    }
    delete stored.fsMinimalRotationSpeed;
    delete stored.fsMinimalBlur;
    if (stored.showBackgroundIcon === false) stored.backgroundIcon = 'off';
    delete stored.showBackgroundIcon;
    const merged = { ...DEFAULT_SETTINGS, ...stored };
    const legacySidePanelOpen = localStorage.getItem('xebrine.sidePanelOpen');
    const legacySidePanelView = localStorage.getItem('xebrine.sidePanelView');
    const storedTrendingLimit = stored.lastfmTrendingLimit ?? stored.lastfmGeoTrendingLimit;
    return {
      ...merged,
      eqBands: normalize_bands(merged.eqBands),
      eqPreamp: normalize_preamp(merged.eqPreamp),
      eqIntensity: normalize_intensity(merged.eqIntensity),
      soundEffects: merged.soundEffects !== false,
      ignoreRules: normalizeIgnoreRules(merged.ignoreRules),
      theme: isThemeId(merged.theme) ? merged.theme : DEFAULT_SETTINGS.theme,
      backgroundIcon:
        merged.backgroundIcon === 'cover' || merged.backgroundIcon === 'xebrine' || merged.backgroundIcon === 'off'
          ? merged.backgroundIcon
          : 'page',
      searchEngine: isSearchEngineId(merged.searchEngine) ? merged.searchEngine : 'google',
      customSearchUrl: typeof merged.customSearchUrl === 'string' ? merged.customSearchUrl : '',
      pageKeyMode: isPageKeyMode(merged.pageKeyMode) ? merged.pageKeyMode : 'off',
      playerBarPosition: merged.playerBarPosition === 'top' ? 'top' : 'bottom',
      playerBarSidebarPosition: merged.playerBarSidebarPosition === 'aside' ? 'aside' : 'below',
      playerBarAsideIncludesSidePanel: merged.playerBarAsideIncludesSidePanel === true,
      playerBarSliderPosition: merged.playerBarSliderPosition === 'above' ? 'above' : 'below',
      playerBarSliderStyle: merged.playerBarSliderStyle === 'line' ? 'line' : 'waveform',
      playerBarLayout: merged.playerBarLayout === 'compact' ? 'compact' : 'comfortable',
      toastSide: merged.toastSide === 'top' ? 'top' : 'bottom',
      toastAlignment:
        merged.toastAlignment === 'left' || merged.toastAlignment === 'middle' ? merged.toastAlignment : 'right',
      fsPlayerStyle: merged.fsPlayerStyle === 'minimal' ? 'minimal' : 'maximal',
      fsMinimalPanel:
        merged.fsMinimalPanel === 'queue' || merged.fsMinimalPanel === 'off' ? merged.fsMinimalPanel : 'lyrics',
      lyricsSource: merged.lyricsSource === 'unison' ? 'unison' : 'lrclib',
      lyricsMode: merged.lyricsMode === 'lax' ? 'lax' : 'strict',
      lyricsTryOtherOnNotFound: merged.lyricsTryOtherOnNotFound === true,
      lyricsAvoidWbw: merged.lyricsAvoidWbw === true,
      lyricsPrefetchNext: merged.lyricsPrefetchNext === true,
      lyricsShowNext: merged.lyricsShowNext === true,
      lyricsColor: merged.lyricsColor === 'white' ? 'white' : 'accent',
      fsMovement: merged.fsMovement as FullscreenMovement,
      fsRotationSpeed: Number.isFinite(merged.fsRotationSpeed)
        ? Math.min(4, Math.max(0, Math.round(merged.fsRotationSpeed * 10) / 10))
        : DEFAULT_SETTINGS.fsRotationSpeed,
      disableTransparencyEffects: merged.disableTransparencyEffects === true,
      sidePanelOpen:
        typeof stored.sidePanelOpen === 'boolean'
          ? stored.sidePanelOpen
          : legacySidePanelOpen === '1',
      sidePanelView:
        stored.sidePanelView === 'lyrics'
          ? 'lyrics'
          : stored.sidePanelView === 'queue'
            ? 'queue'
            : legacySidePanelView === 'lyrics'
              ? 'lyrics'
              : 'queue',
      autoPlayLevel: isAutoPlayLevel(merged.autoPlayLevel) ? merged.autoPlayLevel : 1,
      scrobbleMode: merged.scrobbleMode === 'lax' ? 'lax' : 'strict',
      scrobbleIgnoreRules: normalizeScrobbleIgnoreRules(merged.scrobbleIgnoreRules),
      lastfmLovedTracks: merged.lastfmLovedTracks === true,
      lastfmAmenities: merged.lastfmAmenities === true,
      lastfmGeoAmenities: merged.lastfmGeoAmenities === true,
      lastfmGeoCountry:
        typeof merged.lastfmGeoCountry === 'string' && isLastfmCountry(merged.lastfmGeoCountry)
          ? merged.lastfmGeoCountry
          : '',
      lastfmTrendingLimit: normalizeLastfmTrendingLimit(storedTrendingLimit),
      lastfmGeoHideWorldwideDuplicates: merged.lastfmGeoHideWorldwideDuplicates !== false,
      lastfmAmenitiesDisplayLimit: normalizeLastfmAmenitiesDisplayLimit(
        merged.lastfmAmenitiesDisplayLimit
      ),
      homeSections: normalizeHomeSections(stored.homeSections)
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      null;
    }
  }, [settings]);

  const update = (patch: Partial<Settings>) => {
    const apply = () => setSettings((s) => ({ ...s, ...patch }));
    if ('playerBarSidebarPosition' in patch && document.startViewTransition && !settings.reducedMotion) {
      document.documentElement.classList.add('xe_vt-player-bar');
      const transition = document.startViewTransition(() => flushSync(apply));
      void transition.finished.finally(() => {
        document.documentElement.classList.remove('xe_vt-player-bar');
      });
    } else {
      apply();
    }
  };

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
