import { lazy, useEffect, useRef, useState } from 'react';
import { usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import { useKenBurns } from '../hooks/ken_burns';
import { formatTime } from '../utils/format';
import { LyricsPanel } from './lyrics';
import { ScrollingText } from './scrolling_text';
import { TrackPreviewSlot } from './track_preview_card';
import { AutoMixDrawer } from './auto_mix_drawer';
import { CoverPlaceholder } from './cover_placeholder';
import { CloseIcon, PauseIcon, PlayIcon } from './icons';
import { useCoverDeformation } from '../hooks/cover_deformation';

const FullscreenMinimalPlayer = lazy(() => import('./fs_minimal').then((mod) => ({ default: mod.FullscreenMinimalPlayer })));

interface FullscreenPlayerProps {
  open: boolean;
  playerBarCollapsed: boolean;
  onClose(): void;
}

const EXIT_DURATION_MS = 200;
const ROTATION_BASE_SECONDS = 220;

export function FullscreenPlayer({ open, playerBarCollapsed, onClose }: FullscreenPlayerProps) {
  const {
    current,
    radio_station,
    queue,
    position,
    isPlaying,
    artworkUrl,
    artwork_loading,
    currentTime,
    duration,
    justPlayed,
    autoMixEnabled,
    jumpTo,
    playNow
  } = usePlayer();
  const { settings } = useSettings();
  const minimal = settings.fsPlayerStyle === 'minimal';
  const track = radio_station ? { title: radio_station.name, artist: 'Live radio' } : current?.track ?? null;
  const visible = open && Boolean(track);
  const [rendered, setRendered] = useState(visible);
  const [leaving, setLeaving] = useState(false);
  const washRef = useRef<HTMLDivElement | null>(null);
  const wash_inner_ref = useRef<HTMLDivElement | null>(null);
  const time_ref = useRef({ time: 0, duration: 0, stamp: 0, playing: false });
  const coverRef = useRef<HTMLButtonElement | null>(null);
  const coverHandlers = useCoverDeformation(
    coverRef,
    settings.reducedMotion,
    () => onClose()
  );
  const snapshotRef = useRef<{
    track: NonNullable<typeof track>;
    trackId: string | null;
    radio: boolean;
    queue: typeof queue;
    position: number;
    isPlaying: boolean;
    artworkUrl: typeof artworkUrl;
    artwork_loading: boolean;
    currentTime: number;
    duration: number;
    justPlayed: typeof justPlayed;
  } | null>(null);
  const last_time = time_ref.current;
  if (last_time.time !== currentTime || last_time.duration !== duration || last_time.playing !== isPlaying) {
    time_ref.current = { time: currentTime, duration, stamp: performance.now(), playing: isPlaying };
  }
  if (track) {
    snapshotRef.current = {
      radio: !!radio_station,
      track,
      trackId: radio_station ? null : current?.track.id ?? null,
      queue,
      position,
      isPlaying,
      artworkUrl,
      artwork_loading,
      currentTime,
      duration,
      justPlayed
    };
  }

  useEffect(() => {
    if (visible) {
      setRendered(true);
      setLeaving(false);
      return;
    }
    if (!rendered) return;
    setLeaving(true);
    const timeout = window.setTimeout(() => {
      setRendered(false);
      setLeaving(false);
    }, EXIT_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [visible, rendered]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  useEffect(() => {
    if (!rendered || settings.fsMovement !== 'duration' || settings.reducedMotion) return;
    let raf = 0;
    const frame = () => {
      const el = wash_inner_ref.current;
      const state = time_ref.current;
      if (el && state.duration > 0) {
        const elapsed = state.time + (state.playing ? (performance.now() - state.stamp) / 1000 : 0);
        const fraction = Math.min(1, Math.max(0, elapsed / state.duration));
        el.style.rotate = `${fraction * 360}deg`;
      }
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => {
      cancelAnimationFrame(raf);
      if (wash_inner_ref.current) wash_inner_ref.current.style.rotate = '';
    };
  }, [rendered, settings.fsMovement, settings.reducedMotion]);

  const panning =
    rendered &&
    Boolean(snapshotRef.current?.artworkUrl) &&
    settings.fsMovement === 'ken_burns' &&
    !settings.reducedMotion;

  useKenBurns(washRef, panning, settings.fsKenBurnsIntensity, settings.fsBlur);

  if (!rendered || !snapshotRef.current) return null;

  const {
    radio: display_radio,
    track: displayTrack,
    trackId: displayTrackId,
    queue: displayQueue,
    position: displayPosition,
    isPlaying: displayPlaying,
    artworkUrl: displayArtworkUrl,
    artwork_loading: display_artwork_loading,
    currentTime: displayCurrentTime,
    duration: displayDuration,
    justPlayed: displayJustPlayed
  } = snapshotRef.current;
  const nextItem = displayQueue[displayPosition + 1] ?? null;
  const progress = displayDuration > 0 ? Math.min(100, (displayCurrentTime / displayDuration) * 100) : 0;
  const rotate_with_duration = settings.fsMovement === 'duration' && displayDuration > 0;
  const rotation_speed = Math.min(4, Math.max(0, settings.fsRotationSpeed));
  const rotating_by_speed = settings.fsMovement === 'rotation' && rotation_speed > 0;
  const rotating = rotate_with_duration || rotating_by_speed;

  const backToJustPlayed = () => {
    if (!displayJustPlayed) return;
    const index = displayQueue.findIndex((item) => item.key === displayJustPlayed.key);
    if (index >= 0) jumpTo(index);
    else playNow([displayJustPlayed.track], 0);
  };

  const queue_preview = (
    <div className={`xe_fullscreen-player__queue${autoMixEnabled ? ' xe_fullscreen-player__queue--auto-mix' : ''}`} aria-label="Queue preview">
      <div className="xe_fullscreen-player__queue-item">
        <h3>Up next</h3>
        <TrackPreviewSlot item={nextItem} empty_text="Nothing up next" onPlay={() => jumpTo(displayPosition + 1)} />
      </div>
      <div className="xe_fullscreen-player__queue-item">
        <h3>Just played</h3>
        <TrackPreviewSlot item={displayJustPlayed} empty_text="Nothing yet" onPlay={backToJustPlayed} title="Back to this track" />
      </div>
      <div className="xe_fullscreen-player__queue-item xe_fullscreen-player__auto-mix" aria-hidden={!autoMixEnabled}>
        <h3>Auto mix</h3>
        <AutoMixDrawer inline />
      </div>
    </div>
  );

  return (
    <section
      className={`xe_fullscreen-player xe_fullscreen-player--${minimal ? 'minimal' : 'maximal'}${leaving ? ' xe_fullscreen-player--leaving' : ''}`}
      role="dialog"
      aria-label="Now playing"
    >
      {displayArtworkUrl && (
        <div ref={washRef} className="xe_fullscreen-player__wash-motion" aria-hidden="true">
          <div
            ref={wash_inner_ref}
            className={`xe_fullscreen-player__wash${rotating ? ' xe_fullscreen-player__wash--rotating' : ''}${rotating_by_speed ? ' xe_fullscreen-player__wash--spinning' : ''}${panning ? ' xe_fullscreen-player__wash--panning' : ''}`}
            style={{
              backgroundImage: `url(${displayArtworkUrl})`,
              filter: `blur(${settings.fsBlur}px) saturate(${settings.fsSaturate})`,
              animationDuration: rotating_by_speed ? `${ROTATION_BASE_SECONDS / rotation_speed}s` : undefined
            }}
          />
        </div>
      )}
      {minimal ? (
        <FullscreenMinimalPlayer
          artworkUrl={displayArtworkUrl}
          artwork_loading={display_artwork_loading}
          radio={display_radio}
          trackId={displayTrackId}
          queue_preview={queue_preview}
          coverRef={coverRef}
          coverHandlers={coverHandlers}
          onClose={onClose}
        />
      ) : (
        <>
          <div className="xe_fullscreen-player__top">
            <button type="button" className="xe_icon-btn" onClick={onClose} title="Close the player">
              <CloseIcon size={20} />
            </button>
          </div>
          <div className="xe_fullscreen-player__layout">
          <section className="xe_fullscreen-player__hero" aria-label="Current track">
            <div className="xe_fullscreen-player__cover-wrap">
              <div className="xe_fullscreen-player__cover-glow" aria-hidden="true" />
              <button
                ref={coverRef}
                type="button"
                className="xe_fullscreen-player__cover"
                {...coverHandlers}
                title="Click to close fullscreen player, drag to deform cover art"
                aria-label="Click to close fullscreen player, drag to deform cover art"
              >
                {displayArtworkUrl ? <img src={displayArtworkUrl} alt="" draggable={false} /> : <CoverPlaceholder loading={display_artwork_loading} size={88} />}
              </button>
            </div>
            <div className="xe_fullscreen-player__identity">
              <div
                className={`xe_fullscreen-player__state${
                  playerBarCollapsed ? '' : ' xe_fullscreen-player__state--hidden'
                }`}
                aria-hidden={!playerBarCollapsed}
              >
                {displayPlaying ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
                <span>{display_radio ? 'LIVE' : `${formatTime(displayCurrentTime)} / ${formatTime(displayDuration)}`}</span>
              </div>
              <ScrollingText text={displayTrack.title} className="xe_fullscreen-player__title" />
              <ScrollingText text={displayTrack.artist} className="xe_fullscreen-player__artist" />
              <div
                className={`xe_fullscreen-player__progress${
                  playerBarCollapsed ? '' : ' xe_fullscreen-player__progress--hidden'
                }`}
                aria-hidden="true"
              >
                <span style={{ width: `${progress}%` }} />
              </div>
            </div>
          </section>

          <section
            className="xe_fullscreen-player__panel xe_fullscreen-player__lyrics"
            aria-label={`Lyrics, up next, just played${autoMixEnabled ? ' and auto mix' : ''}`}
          >
            {display_radio ? <p className="xe_empty-note">Live radio</p> : <>
            <h2>Lyrics</h2>
            <LyricsPanel showToolbar={false} variant="fullscreen" />
            {queue_preview}
            </>}
          </section>
          </div>
        </>
      )}
    </section>
  );
}
