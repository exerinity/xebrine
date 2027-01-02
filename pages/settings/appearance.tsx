import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { collapsedSecondaryTools, type SecondaryToolId } from '../../components/player_bar';
import { useLibrary } from '../../context/library_context';
import { getAlbumArt } from '../../management/covers';
import { displayArtist } from '../../utils/groups';
import type { TrackMeta } from '../../types';
import { useLastfmSession } from '../../hooks/lastfm_session';
import { useScrobbleStatus } from '../../hooks/scrobble_status';
import { SCROBBLE_STATUS_LABEL } from '../../utils/scrobble_status';
import { useSettings, type Settings } from '../../context/settings_context';
import { dismissToast, toast } from '../../utils/toast';
import { CoverPlaceholder } from '../../components/cover_placeholder';
import { Slider } from '../../components/slider';
import { AutoMixIcon, AutoPlayIcon, Forward10Icon, LastfmIcon, MoonIcon, MoreIcon, SidePanelIcon, NextIcon, PauseIcon, PrevIcon, RepeatIcon, Rewind10Icon, ShuffleIcon, VolumeIcon } from '../../components/icons';
import { FS_BG_PRESETS, THEMES } from '../../utils/themes';
import { KEN_BURNS_DEFAULT_INTENSITY, KEN_BURNS_MAX_INTENSITY, KEN_BURNS_MIN_INTENSITY } from '../../hooks/ken_burns';

const PREVIEW_WAVEFORM = Float32Array.from(
  { length: 200 },
  (_, index) => Math.abs(Math.sin(index / 22)) * (0.6 + 0.4 * Math.abs(Math.sin(index * 1.7)))
);

function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="xe_segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={`xe_segmented__item${value === option.value ? ' xe_segmented__item--active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function PlayerBarSettings() {
  const { settings, update } = useSettings();
  const volume_ref = useRef<HTMLDivElement | null>(null);
  const [volume_width, set_volume_width] = useState(0);
  const lastfm = useLastfmSession();
  const scrobble_status = useScrobbleStatus();
  const { tracks, getFile } = useLibrary();
  const [sample, set_sample] = useState<TrackMeta | null>(null);
  const [sample_art, set_sample_art] = useState<string | null>();

  useLayoutEffect(() => {
    const el = volume_ref.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => set_volume_width(Math.round(entries[0].contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (sample || tracks.length === 0) return;
    set_sample(tracks[Math.floor(Math.random() * tracks.length)]);
  }, [tracks, sample]);

  useEffect(() => {
    let active = true;
    set_sample_art(sample ? undefined : null);
    if (sample) {
      getAlbumArt(`track:${sample.id}`, sample, getFile).then((url) => {
        if (active) set_sample_art(url);
      });
    }
    return () => {
      active = false;
    };
  }, [sample, getFile]);

  const sample_artist = sample ? displayArtist(sample) : 'Artist';
  const sample_album = sample ? sample.album : 'Album';
  const compact = settings.playerBarLayout === 'compact';
  const waveform_style = settings.playerBarSliderStyle === 'waveform';
  const preview_scrubber = (
    <div className="xe_player-bar__scrubber-slot">
      <div className="xe_scrubber">
        <div className="xe_scrubber__times">
          <span className="xe_scrubber__percent">38%</span>
          <span className="xe_scrubber__time">1:24</span>
        </div>
        <Slider
          value={0.38}
          max={1}
          onChange={() => {}}
          waveform={waveform_style ? PREVIEW_WAVEFORM : null}
          className={`xe_scrubber__slider${waveform_style ? ' xe_scrubber__slider--waveform' : ''}`}
        />
        <div className="xe_scrubber__times xe_scrubber__times--total">
          <span className="xe_scrubber__time">3:42</span>
          <span className="xe_scrubber__percent">62%</span>
        </div>
      </div>
    </div>
  );
  const preview_tools: { id: SecondaryToolId; node: ReactNode }[] = [
    ...(lastfm ? [{
      id: 'lastfm' as const,
      node: (
        <span className={`xe_scrobble-pill xe_scrobble-pill--${scrobble_status}`}>
          <LastfmIcon size={14} />
          <span className="xe_scrobble-pill__label">{SCROBBLE_STATUS_LABEL[scrobble_status]}</span>
        </span>
      )
    }] : []),
    ...(settings.showAutoMixPill ? [{
      id: 'automix' as const,
      node: (
        <span className="xe_automix-pill">
          <AutoMixIcon size={14} />
          <span className="xe_automix-pill__label">Off</span>
        </span>
      )
    }] : []),
    ...(settings.showSleepTimerPill ? [{
      id: 'sleep' as const,
      node: (
        <span className="xe_sleep-pill">
          <MoonIcon size={14} />
          <span className="xe_sleep-pill__label">Off</span>
        </span>
      )
    }] : []),
    { id: 'autoplay' as const, node: <span className="xe_icon-btn"><AutoPlayIcon size={16} /></span> },
    { id: 'side-panel' as const, node: <span className="xe_icon-btn"><SidePanelIcon size={18} /></span> }
  ];
  const preview_collapsed = collapsedSecondaryTools(volume_width, Boolean(lastfm), true, settings.showAutoMixPill, settings.showSleepTimerPill);
  const top = settings.playerBarPosition === 'top';
  const aside = settings.playerBarSidebarPosition === 'aside';
  const bar_right = settings.playerBarAsideIncludesSidePanel ? 'panel' : 'bar';
  const bar_row = aside ? `"side bar ${bar_right}"` : '"bar bar bar"';
  const main_row = '"side main panel"';
  const preview_areas = top ? `${bar_row} ${main_row}` : `${main_row} ${bar_row}`;

  return (
    <>
      <div className="xe_pb-preview-frame" aria-hidden="true">
        <div
          className={`xe_pb-preview${compact ? ' xe_pb-preview--compact' : ''}`}
          style={{ gridTemplateAreas: preview_areas, gridTemplateRows: top ? 'auto 1fr' : '1fr auto' }}
        >
          <div className="xe_pb-preview__side" />
          <div className="xe_pb-preview__main" />
          <div className="xe_pb-preview__panel" />
          <footer
            className={`xe_player-bar${top ? ' xe_player-bar--top' : ''}${compact ? ' xe_player-bar--compact' : ''}`}
            style={{ gridArea: 'bar' }}
          >
            <div className="xe_player-bar__now">
              <div className="xe_player-bar__art">
                {sample_art ? (
                  <img src={sample_art} alt="" />
                ) : (
                  <CoverPlaceholder loading={sample_art === undefined} size={compact ? 18 : 24} />
                )}
              </div>
              <div className="xe_player-bar__titles">
                <span className="xe_player-bar__title">{sample ? sample.title : 'Song title'}</span>
                {compact ? (
                  <span className="xe_player-bar__subtitle">by {sample_artist} on {sample_album}</span>
                ) : (
                  <>
                    <span className="xe_player-bar__subtitle">{sample_artist}</span>
                    <span className="xe_player-bar__subtitle">{sample_album}</span>
                  </>
                )}
              </div>
            </div>
            <div className="xe_player-bar__center">
              {settings.playerBarSliderPosition === 'above' && preview_scrubber}
              <div className="xe_player-bar__controls">
                <span className="xe_icon-btn"><Rewind10Icon size={18} /></span>
                <span className="xe_icon-btn"><ShuffleIcon size={18} /></span>
                <span className="xe_icon-btn"><PrevIcon size={20} /></span>
                <span className="xe_icon-btn xe_icon-btn--primary"><PauseIcon size={22} /></span>
                <span className="xe_icon-btn"><NextIcon size={20} /></span>
                <span className="xe_icon-btn"><RepeatIcon size={18} /></span>
                <span className="xe_icon-btn"><Forward10Icon size={18} /></span>
              </div>
              {settings.playerBarSliderPosition === 'below' && preview_scrubber}
            </div>
            <div className="xe_player-bar__volume" ref={volume_ref}>
              <div className="xe_player-bar__secondary-tools">
                <div className="xe_player-bar__secondary-inline">
                  {preview_tools.filter(({ id }) => !preview_collapsed.has(id)).map(({ id, node }) => <span key={id} className="xe_player-bar__secondary-item">{node}</span>)}
                </div>
                {preview_collapsed.size > 0 && (
                  <span className="xe_icon-btn xe_player-bar__secondary-tools-toggle"><MoreIcon size={18} /></span>
                )}
              </div>
              <span className="xe_player-bar__volume-label"><VolumeIcon size={18} level={2} /></span>
              <div className="xe_player-bar__volume-slider-wrap">
                <Slider value={0.6} max={1.5} onChange={() => {}} className="xe_player-bar__volume-slider" />
              </div>
            </div>
          </footer>
        </div>
      </div>

      <div className="xe_settings__row">
        <span className="xe_settings__row-label">Position</span>
        <Segmented
          label="Player bar position"
          value={settings.playerBarPosition}
          options={[{ value: 'bottom', label: 'Bottom' }, { value: 'top', label: 'Top' }]}
          onChange={(v) => update({ playerBarPosition: v })}
        />
      </div>
      <div className="xe_settings__row">
        <span className="xe_settings__row-label">Width</span>
        <Segmented
          label="Player bar and sidebar"
          value={settings.playerBarSidebarPosition}
          options={[{ value: 'below', label: 'Full-width' }, { value: 'aside', label: 'Beside sidebar' }]}
          onChange={(v) => update({ playerBarSidebarPosition: v })}
        />
      </div>
      {aside && (
        <div className="xe_settings__row">
          <span className="xe_settings__row-label">Side panel</span>
          <Segmented
            label="Player bar and side panel"
            value={settings.playerBarAsideIncludesSidePanel ? 'beside' : 'under'}
            options={[{ value: 'under', label: 'Under it' }, { value: 'beside', label: 'Beside it' }]}
            onChange={(v) => update({ playerBarAsideIncludesSidePanel: v === 'beside' })}
          />
        </div>
      )}
      <div className="xe_settings__row">
        <span className="xe_settings__row-label">Slider</span>
        <Segmented
          label="Player bar slider position"
          value={settings.playerBarSliderPosition}
          options={[{ value: 'above', label: 'Above controls' }, { value: 'below', label: 'Below controls' }]}
          onChange={(v) => update({ playerBarSliderPosition: v })}
        />
      </div>
      <div className="xe_settings__row">
        <span className="xe_settings__row-label">Slider style</span>
        <Segmented
          label="Player bar slider style"
          value={settings.playerBarSliderStyle}
          options={[{ value: 'waveform', label: 'Waveform' }, { value: 'line', label: 'Line' }]}
          onChange={(v) => update({ playerBarSliderStyle: v })}
        />
      </div>
      <div className="xe_settings__row">
        <span className="xe_settings__row-label">Layout</span>
        <Segmented
          label="Player bar layout"
          value={settings.playerBarLayout}
          options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]}
          onChange={(v) => update({ playerBarLayout: v })}
        />
      </div>
      <div className="xe_settings__row">
        <span className="xe_settings__row-label">Visible pills</span>
        <div className="xe_settings__chip-row xe_settings__chip-row--inline">
          <button
            type="button"
            className={`xe_settings__chip${settings.showAutoMixPill ? ' xe_settings__chip--active' : ''}`}
            aria-pressed={settings.showAutoMixPill}
            onClick={() => update({ showAutoMixPill: !settings.showAutoMixPill })}
          >
            Auto mix
          </button>
          <button
            type="button"
            className={`xe_settings__chip${settings.showSleepTimerPill ? ' xe_settings__chip--active' : ''}`}
            aria-pressed={settings.showSleepTimerPill}
            onClick={() => update({ showSleepTimerPill: !settings.showSleepTimerPill })}
          >
            Sleep timer
          </button>
        </div>
      </div>
    </>
  );
}

export function AppearanceSettings({ show_heading }: { show_heading: boolean }) {
  const { settings, update } = useSettings();
  const sample_toast_ref = useRef<number | null>(null);

  const move_toasts = (patch: Partial<Pick<Settings, 'toastSide' | 'toastAlignment'>>) => {
    update(patch);
    if (sample_toast_ref.current !== null) dismissToast(sample_toast_ref.current);
    sample_toast_ref.current = toast.info('Toasts will appear here', 2000, false);
  };

  return (
    <>
      {show_heading && <h2 className="xe_settings__category-heading">Appearance</h2>}
      <section className="xe_settings__section">
        <h2>Theme</h2>
        <div className="xe_settings__chip-row">
          {THEMES.map((themeOption) => {
            const activeTheme = settings.theme === themeOption.id;
            return (
              <button
                key={themeOption.id}
                type="button"
                className={`xe_theme-swatch${activeTheme ? ' xe_theme-swatch--active' : ''}${themeOption.id === 'adaptive' ? ' xe_theme-swatch--adaptive' : ''
                  }`}
                aria-pressed={activeTheme}
                onClick={() => update({ theme: themeOption.id })}
              >
                <span
                  className="xe_theme-swatch__dot"
                  style={{
                    background: `linear-gradient(135deg, ${themeOption.swatch[0]} 50%, ${themeOption.swatch[1]} 50%)`,
                    borderColor: themeOption.swatch[2]
                  }}
                />
                {themeOption.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="xe_settings__section">
        <h2>Page background</h2>
        <label className="xe_settings__radio">
          <input
            type="radio"
            name="background-icon"
            checked={settings.backgroundIcon === 'page'}
            onChange={() => update({ backgroundIcon: 'page' })}
          />
          <span>Page icon</span>
        </label>
        <label className="xe_settings__radio">
          <input
            type="radio"
            name="background-icon"
            checked={settings.backgroundIcon === 'cover'}
            onChange={() => update({ backgroundIcon: 'cover' })}
          />
          <span>Cover art</span>
        </label>
        <label className="xe_settings__radio">
          <input
            type="radio"
            name="background-icon"
            checked={settings.backgroundIcon === 'xebrine'}
            onChange={() => update({ backgroundIcon: 'xebrine' })}
          />
          <span>Xebrine icon</span>
        </label>
        <label className="xe_settings__radio">
          <input
            type="radio"
            name="background-icon"
            checked={settings.backgroundIcon === 'off'}
            onChange={() => update({ backgroundIcon: 'off' })}
          />
          <span>Off</span>
        </label>
      </section>

      <section className="xe_settings__section">
        <h2>Player bar</h2>
        <PlayerBarSettings />
      </section>

      <section className="xe_settings__section">
        <h2>Toasts</h2>
        <div className="xe_settings__row">
          <span className="xe_settings__row-label">Position</span>
          <Segmented
            label="Toast position"
            value={settings.toastSide}
            options={[{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }]}
            onChange={(v) => move_toasts({ toastSide: v })}
          />
        </div>
        <div className="xe_settings__row">
          <span className="xe_settings__row-label">Alignment</span>
          <Segmented
            label="Toast alignment"
            value={settings.toastAlignment}
            options={[{ value: 'left', label: 'Left' }, { value: 'middle', label: 'Middle' }, { value: 'right', label: 'Right' }]}
            onChange={(v) => move_toasts({ toastAlignment: v })}
          />
        </div>
      </section>

      <section className="xe_settings__section">
        <h2>Lyrics and fullscreen player</h2>
        <div className="xe_settings__row">
          <span className="xe_settings__row-label">Active lyrics</span>
          <Segmented
            label="Active lyrics colour"
            value={settings.lyricsColor}
            options={[{ value: 'white', label: 'White' }, { value: 'accent', label: 'Accent' }]}
            onChange={(v) => update({ lyricsColor: v })}
          />
        </div>
        <div className="xe_settings__row">
          <span className="xe_settings__row-label">Style</span>
          <Segmented
            label="Fullscreen player style"
            value={settings.fsPlayerStyle}
            options={[{ value: 'maximal', label: 'Maximal' }, { value: 'minimal', label: 'Minimal' }]}
            onChange={(v) => update({ fsPlayerStyle: v })}
          />
        </div>
        <p className="xe_settings__hint">
          {settings.fsPlayerStyle === 'maximal'
            ? 'Maximal shows artwork, lyrics, queue, just played, and auto mix'
            : 'Minimal is just the artwork, with lyrics or the queue beside it if you want'}
        </p>
      </section>

      <section className="xe_settings__section">
        <h2>Fullscreen player background</h2>
        <p className="xe_settings__hint">Right-click a slider to reset it to default</p>
        <div className="xe_settings__chip-row">
          {FS_BG_PRESETS.map((preset) => {
            const activePreset = settings.fsBlur === preset.blur && settings.fsSaturate === preset.saturate;
            return (
              <button
                key={preset.label}
                type="button"
                className={`xe_settings__chip${activePreset ? ' xe_settings__chip--active' : ''}`}
                aria-pressed={activePreset}
                onClick={() => update({ fsBlur: preset.blur, fsSaturate: preset.saturate })}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <h2>Blur</h2>
        <div className="xe_settings__slider-row">
          <Slider value={settings.fsBlur} min={0} max={120} wheelStep={1} resetTo={56} onChange={(v) => update({ fsBlur: Math.round(v) })} ariaLabel="Fullscreen player background blur" />
          <span className="xe_settings__slider-value">{settings.fsBlur}px</span>
        </div>
        <h2>Saturation</h2>
        <div className="xe_settings__slider-row">
          <Slider value={settings.fsSaturate} min={0} max={3} wheelStep={0.05} resetTo={1.35} onChange={(v) => update({ fsSaturate: Math.round(v * 100) / 100 })} ariaLabel="Fullscreen player background saturation" />
          <span className="xe_settings__slider-value">{settings.fsSaturate.toFixed(2)}x</span>
        </div>
        <h2>Movement</h2>
        <Segmented
          label="Fullscreen player background movement"
          value={settings.fsMovement}
          options={[
            { value: 'none', label: 'None' },
            { value: 'ken_burns', label: 'Ken burns' },
            { value: 'rotation', label: 'Rotation' },
            { value: 'duration', label: 'Rotate (duration)' }
          ]}
          onChange={(v) => update({ fsMovement: v })}
        />
        {settings.fsMovement === 'ken_burns' && (
          <div className="xe_settings__slider-row">
            <Slider value={settings.fsKenBurnsIntensity} min={KEN_BURNS_MIN_INTENSITY} max={KEN_BURNS_MAX_INTENSITY} wheelStep={0.1} resetTo={KEN_BURNS_DEFAULT_INTENSITY} onChange={(v) => update({ fsKenBurnsIntensity: Math.round(v * 10) / 10 })} ariaLabel="Ken Burns speed" />
            <span className="xe_settings__slider-value">{settings.fsKenBurnsIntensity.toFixed(1)}x</span>
          </div>
        )}
        {settings.fsMovement === 'rotation' && (
          <div className="xe_settings__slider-row">
            <Slider value={settings.fsRotationSpeed} min={0} max={4} wheelStep={0.1} resetTo={1} onChange={(v) => update({ fsRotationSpeed: Math.round(v * 10) / 10 })} ariaLabel="Fullscreen player background rotation speed" />
            <span className="xe_settings__slider-value">{settings.fsRotationSpeed === 0 ? 'Off' : `${settings.fsRotationSpeed.toFixed(1)}x`}</span>
          </div>
        )}
        <p className="xe_settings__hint">{settings.reducedMotion ? 'Reduced motion is on...' : settings.fsMovement === 'duration' ? 'One revolution over the duration of the song - note: it will stay still on radio as there is no duration to count off' : settings.fsMovement === 'rotation' ? '1x is one revolution every 220 seconds' : settings.fsMovement === 'ken_burns' ? 'Higher is faster' : 'The background stays still'}</p>
      </section>
    </>
  );
}
