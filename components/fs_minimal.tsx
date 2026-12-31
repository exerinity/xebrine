import { useCallback, useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode, type RefObject } from 'react';
import { useSettings } from '../context/settings_context';
import { use_instrumental } from '../hooks/instrumental';
import { LyricsPanel } from './lyrics';
import { QueueList } from './queue_list';
import { CoverPlaceholder } from './cover_placeholder';
import { CloseIcon, LyricsIcon, QueueIcon } from './icons';

type CoverHandlers = Pick<
  ComponentPropsWithoutRef<'button'>,
  'onClick' | 'onMouseMove' | 'onMouseLeave' | 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'
>;

interface FullscreenMinimalPlayerProps {
  artworkUrl: string | null;
  artwork_loading: boolean;
  radio: boolean;
  trackId: string | null;
  queue_preview: ReactNode;
  coverRef: RefObject<HTMLButtonElement | null>;
  coverHandlers: CoverHandlers;
  onClose(): void;
}

const CLOSE_BUTTON_IDLE_MS = 4500;

export function FullscreenMinimalPlayer({
  artworkUrl,
  artwork_loading,
  radio,
  trackId,
  queue_preview,
  coverRef,
  coverHandlers,
  onClose
}: FullscreenMinimalPlayerProps) {
  const { settings, update } = useSettings();
  const [lyrics_hidden, set_lyrics_hidden] = useState(false);
  const [close_hidden, set_close_hidden] = useState(false);
  const close_timer = useRef(0);
  const panel = settings.fsMinimalPanel;
  const shown_panel_ref = useRef(panel);
  if (panel !== 'off') shown_panel_ref.current = panel;
  const shown_panel = shown_panel_ref.current;
  const hide_panel = panel === 'off' || (panel === 'lyrics' && (lyrics_hidden || radio));

  const instrumental = use_instrumental(trackId);

  const toggle_panel = (next: 'lyrics' | 'queue') => update({ fsMinimalPanel: panel === next ? 'off' : next });

  const show_close_button = useCallback(() => {
    set_close_hidden(false);
    window.clearTimeout(close_timer.current);
    close_timer.current = window.setTimeout(() => set_close_hidden(true), CLOSE_BUTTON_IDLE_MS);
  }, []);

  useEffect(() => {
    set_lyrics_hidden(false);
  }, [trackId]);

  useEffect(() => {
    show_close_button();
    window.addEventListener('mousemove', show_close_button);
    return () => {
      window.clearTimeout(close_timer.current);
      window.removeEventListener('mousemove', show_close_button);
    };
  }, [show_close_button]);

  return (
    <>
      <div className={`xe_fullscreen-player__top${close_hidden ? ' xe_fullscreen-player__top--hidden' : ''}`}>
        <button
          type="button"
          className={`xe_icon-btn${panel === 'lyrics' && !instrumental ? ' xe_icon-btn--active' : ''}`}
          onClick={() => toggle_panel('lyrics')}
          title={instrumental ? 'Instrumental' : panel === 'lyrics' ? 'Hide lyrics' : 'Show lyrics'}
          aria-pressed={panel === 'lyrics'}
          disabled={radio || instrumental}
        >
          <LyricsIcon size={20} />
        </button>
        <button
          type="button"
          className={`xe_icon-btn${panel === 'queue' ? ' xe_icon-btn--active' : ''}`}
          onClick={() => toggle_panel('queue')}
          title={panel === 'queue' ? 'Hide queue' : 'Show queue'}
          aria-pressed={panel === 'queue'}
        >
          <QueueIcon size={20} />
        </button>
        <button type="button" className="xe_icon-btn" onClick={onClose} title="Close the player">
          <CloseIcon size={20} />
        </button>
      </div>
      <div
        className={`xe_fullscreen-player__minimal-layout${
          hide_panel ? ' xe_fullscreen-player__minimal-layout--centered' : ''
        }`}
      >
        <section className="xe_fullscreen-player__minimal-artwork" aria-label="Current track artwork">
          <button
            ref={coverRef}
            type="button"
            className="xe_fullscreen-player__cover xe_fullscreen-player__minimal-cover"
            {...coverHandlers}
            title="Click to close fullscreen player, drag to deform cover art"
            aria-label="Click to close fullscreen player, drag to deform cover art"
          >
            {artworkUrl ? <img src={artworkUrl} alt="" draggable={false} /> : <CoverPlaceholder loading={artwork_loading} size={96} />}
          </button>
        </section>
        <section
          className="xe_fullscreen-player__minimal-panel"
          aria-label={shown_panel === 'queue' ? 'Queue' : 'Lyrics'}
          aria-hidden={hide_panel}
          inert={hide_panel}
        >
          {shown_panel === 'queue' && (
            <div key="queue" className="xe_fullscreen-player__minimal-view">
              <div className="xe_fullscreen-player__minimal-queue">
                <QueueList on_navigate={onClose} />
              </div>
              {!radio && queue_preview}
            </div>
          )}
          {shown_panel === 'lyrics' && !radio && (
            <div key="lyrics" className="xe_fullscreen-player__minimal-view">
              <LyricsPanel showToolbar={false} variant="fullscreen" onHideLyricsChange={set_lyrics_hidden} />
            </div>
          )}
        </section>
      </div>
    </>
  );
}
