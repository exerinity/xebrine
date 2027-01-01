import { useRef, useState } from 'react';
import { usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import { useWaveform } from '../hooks/waveform';
import { waveform_decibels } from '../audio/waveform';
import { formatTime, parseSeekInput } from '../utils/format';
import { Slider } from './slider';
import { Modal } from './modal';
import { ContextMenu, type ContextMenuItem } from './context_menu';
import { KeyIcon, RefreshIcon, SortAscendingIcon } from './icons';

const CONTEXT_MENU_ICON = 16;

const TIME_MODE_KEY = 'xebrine.timeMode';

type TimeMode = 'elapsed' | 'remaining';

function loadTimeMode(): TimeMode {
  return localStorage.getItem(TIME_MODE_KEY) === 'remaining' ? 'remaining' : 'elapsed';
}

export function Scrubber() {
  const { currentTime, duration, seek, current, radio_station, guess } = usePlayer();
  const { settings } = useSettings();
  const waveform_style = settings.playerBarSliderStyle === 'waveform';
  const waveform = useWaveform(waveform_style && !radio_station && !guess ? current?.track ?? null : null);
  const [dragValue, setDragValue] = useState<number | null>(null);
  const [timeMode, setTimeMode] = useState<TimeMode>(loadTimeMode);
  const [seekModalOpen, setSeekModalOpen] = useState(false);
  const [seekInput, setSeekInput] = useState('');
  const [hover, set_hover] = useState<{ x: number; fraction: number } | null>(null);
  const slider_wrap_ref = useRef<HTMLDivElement | null>(null);
  const [context_menu, set_context_menu] = useState<{ x: number; y: number } | null>(null);

  const shown = dragValue ?? currentTime;
  const parsedSeek = parseSeekInput(seekInput, duration);
  const submitSeek = () => {
    if (parsedSeek === null) return;
    seek(parsedSeek);
  };
  const open_seek_modal = () => {
    setSeekInput('');
    setSeekModalOpen(true);
  };
  const toggleTimeMode = () => {
    const mode: TimeMode = timeMode === 'elapsed' ? 'remaining' : 'elapsed';
    setTimeMode(mode);
    try {
      localStorage.setItem(TIME_MODE_KEY, mode);
    } catch {
      null;
    }
  };

  const durationLabel = radio_station ? 'LIVE' : !current
    ? '-:--'
    : timeMode === 'elapsed'
      ? formatTime(duration)
      : `-${formatTime(Math.max(0, duration - shown))}`;
  const elapsed_percent = duration > 0 ? Math.min(100, Math.round((shown / duration) * 100)) : 0;
  const percent_label = (percent: number) => radio_station ? '' : current ? `${percent}%` : '--%';
  const track_hover = (clientX: number) => {
    const rect = slider_wrap_ref.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || !current || radio_station || duration <= 0) return;
    const x = Math.min(rect.width, Math.max(0, clientX - rect.left));
    set_hover({ x, fraction: x / rect.width });
  };
  const context_menu_items: ContextMenuItem[] = [
    {
      heading: 'Scrubber...',
      label: 'Restart the track (0s)',
      icon: <RefreshIcon size={CONTEXT_MENU_ICON} />,
      onSelect: () => seek(0)
    },
    {
      label: 'Open seek modal',
      icon: <KeyIcon size={CONTEXT_MENU_ICON} />,
      onSelect: open_seek_modal
    },
    {
      label: 'Toggle duration / remaining',
      icon: <SortAscendingIcon size={CONTEXT_MENU_ICON} />,
      onSelect: toggleTimeMode
    }
  ];

  return (
    <div className="xe_scrubber">
      <div className="xe_scrubber__times">
        <span className="xe_scrubber__percent" aria-hidden="true" title="Percent elapsed">
          {percent_label(elapsed_percent)}
        </span>
        <span className="xe_scrubber__time">{current ? formatTime(shown) : '-:--'}</span>
      </div>
      <div
        ref={slider_wrap_ref}
        className="xe_scrubber__slider-wrap"
        onPointerMove={(e) => track_hover(e.clientX)}
        onPointerLeave={() => set_hover(null)}
      >
        <Slider
          value={shown}
          max={duration || 1}
          onChange={setDragValue}
          onCommit={(v) => {
            seek(v);
            setDragValue(null);
          }}
          wheelStep={5}
          hoverAt={hover ? hover.fraction * duration : undefined}
          waveform={waveform}
          disabled={!current}
          ariaLabel="Seek"
          className={`xe_scrubber__slider${waveform_style ? ' xe_scrubber__slider--waveform' : ''}`}
          onContextMenu={
            current && !radio_station
              ? (e) => {
                  e.preventDefault();
                  set_context_menu({ x: e.clientX, y: e.clientY });
                }
              : undefined
          }
        />
        {hover && (
          <span
            className={`xe_scrubber__tooltip${settings.playerBarSliderPosition === 'above' ? ' xe_scrubber__tooltip--under' : ''}`}
            style={{ left: hover.x }}
          >
            {formatTime(hover.fraction * duration)} ({Math.round(hover.fraction * 100)}%)
            {waveform && waveform !== 'loading' && ` ${waveform_decibels(waveform, hover.fraction)}`}
          </span>
        )}
      </div>
      <div className="xe_scrubber__times xe_scrubber__times--total">
        <button
          type="button"
          className="xe_scrubber__time"
          onClick={toggleTimeMode}
          disabled={!!radio_station || !!guess}
          title={radio_station ? 'Live radio cannot be seeked' : 'Toggle duration / remaining'}
        >
          {durationLabel}
        </button>
        <span className="xe_scrubber__percent" aria-hidden="true" title="Percent remaining">
          {percent_label(100 - elapsed_percent)}
        </span>
      </div>
      {seekModalOpen && (
        <Modal title="Set playback time" onClose={() => setSeekModalOpen(false)}>
          <form
            className="xe_seek-form"
            onSubmit={(e) => {
              e.preventDefault();
              submitSeek();
            }}
          >
            <input
              className="xe_search-input"
              type="text"
              autoFocus
              value={seekInput}
              onChange={(e) => setSeekInput(e.target.value)}
            />
            <p className="xe_seek-form__hint">
              {seekInput.trim() === ''
                ? `Enter a timestamp (1:23), seconds (93), or percentage (40%) to jump to`
                : parsedSeek === null
                  ? "Invalid or unparsable time..."
                  : `Go to ${formatTime(parsedSeek)}`}
            </p>
            <div className="xe_seek-form__actions">
              <button type="button" className="xe_btn xe_btn--quiet" onClick={() => setSeekModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="xe_btn xe_btn--accent" disabled={parsedSeek === null}>
                Go
              </button>
            </div>
          </form>
        </Modal>
      )}
      {context_menu && (
        <ContextMenu
          x={context_menu.x}
          y={context_menu.y}
          items={context_menu_items}
          onClose={() => set_context_menu(null)}
        />
      )}
    </div>
  );
}
