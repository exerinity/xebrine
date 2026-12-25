import { useEffect, useRef, useState } from 'react';
import { fits_incoming } from '../audio/bpm';
import { usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import { use_drawer_presence } from '../hooks/drawer_presence';
import { formatTime, playback_duration } from '../utils/format';
import { AutoMixIcon, CheckIcon } from './icons';
import { Spinner } from './spinner';

interface MixStatus {
  label: string;
  detail: string;
  spinner: boolean;
  done: boolean;
  progress: number | null;
}

interface PerformanceMemory {
  usedJSHeapSize: number;
}

type PerformanceWithMemory = Performance & { memory?: PerformanceMemory };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function AutoMixDrawer({ inline = false, hidden = false }: { inline?: boolean; hidden?: boolean }) {
  const {
    autoMixEnabled,
    autoMixPhase,
    autoMixColor,
    autoMixBpm,
    autoMixProgress,
    currentTime,
    duration,
    queue,
    position,
    current,
    repeatMode,
    sleep_timer_stops_after_current
  } = usePlayer();
  const { settings } = useSettings();
  const [justDone, setJustDone] = useState(false);
  const [memoryUsage, setMemoryUsage] = useState<number | null>(null);
  const prevPhaseRef = useRef(autoMixPhase);
  const doneTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = autoMixPhase;
    if (prev === 'switching' && autoMixPhase === 'idle') {
      setJustDone(true);
      if (doneTimeoutRef.current) window.clearTimeout(doneTimeoutRef.current);
      doneTimeoutRef.current = window.setTimeout(() => setJustDone(false), 1800);
    } else if (autoMixPhase !== 'idle') {
      setJustDone(false);
    }
  }, [autoMixPhase]);

  useEffect(() => {
    return () => {
      if (doneTimeoutRef.current) window.clearTimeout(doneTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (autoMixPhase !== 'mixing') {
      setMemoryUsage(null);
      return;
    }
    const updateMemoryUsage = () => {
      const memory = (performance as PerformanceWithMemory).memory;
      setMemoryUsage(memory && Number.isFinite(memory.usedJSHeapSize) ? memory.usedJSHeapSize : null);
    };
    updateMemoryUsage();
    const timer = window.setInterval(updateMemoryUsage, 1000);
    return () => window.clearInterval(timer);
  }, [autoMixPhase]);

  const fade = settings.autoMixDuration;
  const track_duration = playback_duration(duration, current?.track.duration ?? 0);
  const mixPoint = track_duration - fade;
  const secondsUntilMix = mixPoint - currentTime;
  const trackFadeProgress = fade > 0 ? clamp01((currentTime - mixPoint) / fade) : 0;
  const fadeProgress = autoMixProgress ?? trackFadeProgress;

  const next_for_mix = queue[position + 1] ?? null;
  const hasNextTrack = next_for_mix != null;
  const hold_reason =
    repeatMode === 'one'
      ? 'Repeat one is on'
      : sleep_timer_stops_after_current
        ? 'The sleep timer will stop after this track'
        : track_duration <= fade
          ? `This track is shorter than the ${formatSeconds(fade)}s transition`
          : next_for_mix && !fits_incoming(next_for_mix.track.duration, fade)
            ? `The next track is too short for the ${formatSeconds(fade)}s transition`
            : !autoMixBpm
              ? 'The BPM could not be read'
              : null;

  const status = getStatus({
    phase: autoMixPhase,
    justDone,
    fadeProgress,
    secondsUntilMix,
    mixPoint,
    currentTime,
    bpm: autoMixBpm,
    memoryUsage,
    transitionDuration: fade,
    hasNextTrack,
    hold_reason
  });

  const accent = autoMixColor ? ` xe_automix-drawer--${autoMixColor}` : '';
  const visible = autoMixEnabled && !hidden;
  const drawer_presence = use_drawer_presence(visible);

  if (!drawer_presence.mounted) return null;

  return (
    <div
      ref={drawer_presence.drawer_ref}
      className={`xe_automix-drawer${drawer_presence.open ? ' xe_automix-drawer--open' : ''}${inline ? ' xe_automix-drawer--inline' : ''}${accent}`}
      aria-hidden={!visible}
      inert={!visible}
    >
      <div className="xe_automix-drawer__head">
        {status.spinner ? (
          <Spinner size={11} />
        ) : status.done ? (
          <CheckIcon size={11} />
        ) : (
          <AutoMixIcon size={12} />
        )}
        <span className="xe_automix-drawer__title">{status.label}</span>
      </div>
      <div
        className={`xe_automix-drawer__bar${
          status.progress === null ? ' xe_automix-drawer__bar--indeterminate' : ''
        }`}
      >
        <div
          className="xe_automix-drawer__fill"
          style={status.progress === null ? undefined : { width: `${status.progress * 100}%` }}
        />
      </div>
      <div className="xe_automix-drawer__meta">{status.detail}</div>
    </div>
  );
}

function getStatus(input: {
  phase: string;
  justDone: boolean;
  fadeProgress: number;
  secondsUntilMix: number;
  mixPoint: number;
  currentTime: number;
  bpm: { current: number; next: number } | null;
  memoryUsage: number | null;
  transitionDuration: number;
  hasNextTrack: boolean;
  hold_reason: string | null;
}): MixStatus {
  const {
    phase,
    justDone,
    fadeProgress,
    secondsUntilMix,
    mixPoint,
    currentTime,
    bpm,
    memoryUsage,
    transitionDuration,
    hasNextTrack,
    hold_reason
  } = input;

  if (phase === 'analyzing-current') {
    return { label: 'Analyzing current...', detail: 'Reading the BPM of the current song', spinner: true, done: false, progress: null };
  }
  if (phase === 'analyzing-next') {
    return { label: 'Analyzing next...', detail: 'Reading the BPM of the next song', spinner: true, done: false, progress: null };
  }
  if (phase === 'mixing') {
    const progressLabel = `${Math.round(clamp01(fadeProgress) * 100)}%`;
    const memoryLabel = memoryUsage === null ? '--' : formatMemory(memoryUsage);
    return fadeProgress < 0.55
      ? {
          label: 'Mixing...',
          detail: `Auto mix ongoing: ${progressLabel} - MEM: ${memoryLabel}`,
          spinner: true,
          done: false,
          progress: fadeProgress
        }
      : {
          label: 'Finishing up...',
          detail: `Auto mix ongoing: ${progressLabel} - MEM: ${memoryLabel}`,
          spinner: true,
          done: false,
          progress: fadeProgress
        };
  }
  if (phase === 'switching') {
    return { label: 'Changing playback', detail: 'Handing over to the next track', spinner: false, done: false, progress: 1 };
  }
  if (justDone) {
    return { label: 'Done', detail: 'Mixed into the next track', spinner: false, done: true, progress: 1 };
  }
  if (!hasNextTrack) {
    return {
      label: 'Enqueue more songs to auto mix',
      detail: 'Add another track after the one that is playing',
      spinner: false,
      done: false,
      progress: null
    };
  }
  if (hold_reason) {
    return {
      label: 'Auto mix on hold',
      detail: hold_reason,
      spinner: false,
      done: false,
      progress: null
    };
  }
  if (secondsUntilMix > 0) {
    const transitionTime = formatTime(Math.ceil(secondsUntilMix));
    const transitionDurationLabel = `(${formatSeconds(transitionDuration)}s)`;
    return {
      label: 'Auto mix ready',
      detail: bpm
        ? `${formatBpm(bpm.current)} > ${formatBpm(bpm.next)} - transition starts in ${transitionTime} ${transitionDurationLabel}`
        : `Transition starts in ${transitionTime} ${transitionDurationLabel}`,
      spinner: false,
      done: false,
      progress: mixPoint > 0 ? clamp01(currentTime / mixPoint) : 0
    };
  }
  return {
    label: 'Transition imminent',
    detail: 'Crossfade will start at the end of this track',
    spinner: false,
    done: false,
    progress: 1
  };
}

function formatBpm(bpm: number): string {
  return Number.isInteger(bpm) ? String(bpm) : bpm.toFixed(1).replace(/\.0$/, '');
}

function formatMemory(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function formatSeconds(seconds: number): string {
  return Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1).replace(/\.0$/, '');
}
