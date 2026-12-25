import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction
} from 'react';
import {
  analyze_track,
  classify_mix,
  equal_power_fade_curves,
  fits_incoming,
  plan_crossfade,
  type TrackAnalysis
} from '../../audio/bpm';
import type { QueueItem, TrackMeta } from '../../types';
import { toast } from '../../utils/toast';
import type { PlayerAudioGraph } from './audio_graph';
import { clamp, playback_duration } from '../../utils/format';
import { loadAutoMix, saveAutoMix } from './storage';
import type { AutoMixBpm, AutoMixColor, AutoMixPhase, RepeatMode } from './types';

const FADE_CURVES = equal_power_fade_curves(64);
const MEDIA_LATENCY = 0;
const MIN_FADE_SECONDS = 3;
const CANCEL_FADE_SECONDS = 0.3;
const SYNC_ATTEMPTS = 3;
const SYNC_TOLERANCE_SECONDS = 0.01;
const SYNC_NUDGE_SECONDS = 0.4;
const SYNC_SETTLE_MS = 80;
const SEEK_TIMEOUT_MS = 1000;

interface QueueSnapshot {
  items: QueueItem[];
  position: number;
}

interface PendingMix {
  key: string;
  outgoing: TrackAnalysis;
  incoming: TrackAnalysis;
  status: 'green' | 'orange' | 'red';
}

interface UseAutoMixOptions {
  audio: HTMLAudioElement;
  audioGraph: PlayerAudioGraph;
  current: QueueItem | null;
  getFile(track: TrackMeta): Promise<File>;
  queueRef: RefObject<QueueSnapshot>;
  loaded_key_ref: RefObject<string | null>;
  repeatMode: RepeatMode;
  stops_after_current: boolean;
  transitionDuration: number;
  setCurrentTime: Dispatch<SetStateAction<number>>;
  setDuration: Dispatch<SetStateAction<number>>;
  on_take_over(): void;
}

function ramp_gain(node: GainNode, target: number, now: number, seconds: number) {
  const level = node.gain.value;
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(level, now);
  node.gain.linearRampToValueAtTime(target, now + seconds);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function useAutoMix({
  audio,
  audioGraph,
  current,
  getFile,
  queueRef,
  loaded_key_ref,
  repeatMode,
  stops_after_current,
  transitionDuration,
  setCurrentTime,
  setDuration,
  on_take_over
}: UseAutoMixOptions) {
  const {
    audioContextRef,
    mediaFadeGainRef,
    mixFadeGainRef,
    ensureGraph,
    ensureMixBus,
    clearRateGlide,
    glidePlaybackRateToUnity
  } = audioGraph;
  const getFileRef = useRef(getFile);
  getFileRef.current = getFile;
  const on_take_over_ref = useRef(on_take_over);
  on_take_over_ref.current = on_take_over;
  const stays_on_current = repeatMode === 'one' || stops_after_current;
  const stays_on_current_ref = useRef(stays_on_current);
  stays_on_current_ref.current = stays_on_current;
  const transitionDurationRef = useRef(transitionDuration);
  transitionDurationRef.current = transitionDuration;

  const [enabled, setEnabled] = useState(loadAutoMix);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const [analysis_phase, set_analysis_phase] = useState<AutoMixPhase>('idle');
  const [mix_phase, set_mix_phase] = useState<AutoMixPhase | null>(null);
  const [color, setColor] = useState<AutoMixColor>(null);
  const [bpm, setBpm] = useState<AutoMixBpm | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const pendingMixRef = useRef<PendingMix | null>(null);
  const crossfadeActiveRef = useRef(false);
  const taken_over_ref = useRef(false);
  const mix_attempt_ref = useRef(0);
  const mixSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const mixStartContextTimeRef = useRef(0);
  const mixStartOffsetRef = useRef(0);
  const mixRateRef = useRef(1);
  const mixFadeDurationRef = useRef(0);
  const handoffPendingRef = useRef(false);
  const preloadedBufferRef = useRef<{ key: string; buffer: Promise<AudioBuffer> } | null>(null);
  const crossfadeTargetKeyRef = useRef<string | null>(null);

  const holds_current = useCallback(() => {
    const queue = queueRef.current;
    return loaded_key_ref.current === (queue.items[queue.position]?.key ?? null);
  }, [loaded_key_ref, queueRef]);

  const reset_mix = useCallback(() => {
    mix_attempt_ref.current++;
    crossfadeActiveRef.current = false;
    taken_over_ref.current = false;
    handoffPendingRef.current = false;
    crossfadeTargetKeyRef.current = null;
    mixStartContextTimeRef.current = 0;
    mixFadeDurationRef.current = 0;
    setProgress(null);
    set_mix_phase(null);
  }, []);

  const cancelCrossfade = useCallback(() => {
    clearRateGlide();
    audio.playbackRate = 1;
    if (!crossfadeActiveRef.current) return;
    reset_mix();
    const context = audioContextRef.current;
    const mediaFadeGain = mediaFadeGainRef.current;
    if (context && mediaFadeGain) {
      if (holds_current()) {
        ramp_gain(mediaFadeGain, 1, context.currentTime, CANCEL_FADE_SECONDS);
      } else {
        mediaFadeGain.gain.cancelScheduledValues(context.currentTime);
        mediaFadeGain.gain.setValueAtTime(0, context.currentTime);
      }
    }
    if (mixSourceRef.current) {
      try {
        mixSourceRef.current.stop();
      } catch {
        null;
      }
      mixSourceRef.current.disconnect();
      mixSourceRef.current = null;
    }
    if (context && mixFadeGainRef.current) {
      mixFadeGainRef.current.gain.cancelScheduledValues(context.currentTime);
      mixFadeGainRef.current.gain.setValueAtTime(0, context.currentTime);
    }
  }, [audio, audioContextRef, clearRateGlide, holds_current, mediaFadeGainRef, mixFadeGainRef, reset_mix]);

  const mix_position = useCallback(() => {
    const context = audioContextRef.current;
    if (!context) return 0;
    return Math.max(
      0,
      mixStartOffsetRef.current +
        mixRateRef.current * (context.currentTime - mixStartContextTimeRef.current)
    );
  }, [audioContextRef]);

  const get_mix_playback = useCallback(() => {
    const buffer = mixSourceRef.current?.buffer;
    if (!taken_over_ref.current || !buffer) return null;
    return { time: Math.min(mix_position(), buffer.duration), duration: buffer.duration };
  }, [mix_position]);

  const take_over = useCallback(() => {
    const queue = queueRef.current;
    if (queue.items[queue.position + 1]?.key !== crossfadeTargetKeyRef.current) {
      cancelCrossfade();
      return false;
    }
    taken_over_ref.current = true;
    on_take_over_ref.current();
    return true;
  }, [cancelCrossfade, queueRef]);

  const follow_mix = useCallback(
    async (position: () => number) => {
      const source = mixSourceRef.current;
      if (!source) return;
      const rate = mixRateRef.current;
      audio.currentTime = position();
      await Promise.race([
        new Promise((resolve) => audio.addEventListener('seeked', resolve, { once: true })),
        wait(SEEK_TIMEOUT_MS)
      ]);
      for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt++) {
        await wait(SYNC_SETTLE_MS);
        if (mixSourceRef.current !== source) return;
        const drift = position() - audio.currentTime;
        if (Math.abs(drift) < SYNC_TOLERANCE_SECONDS) return;
        audio.playbackRate = clamp(rate + drift / SYNC_NUDGE_SECONDS, 0.5, 2);
        await wait(SYNC_NUDGE_SECONDS * 1000);
        if (mixSourceRef.current !== source) return;
        audio.playbackRate = rate;
      }
    },
    [audio]
  );

  const finishHandoff = useCallback(
    (handoffRate = 1) => {
      const context = audioContextRef.current;
      const source = mixSourceRef.current;
      const mediaFadeGain = mediaFadeGainRef.current;
      const mixFadeGain = mixFadeGainRef.current;
      if (!context || !source) return;
      const now = context.currentTime;
      const swapSeconds = 0.12;
      if (mediaFadeGain) ramp_gain(mediaFadeGain, 1, now, swapSeconds);
      if (mixFadeGain) ramp_gain(mixFadeGain, 0, now, swapSeconds);
      try {
        source.stop(now + swapSeconds + 0.03);
      } catch {
        null;
      }
      window.setTimeout(() => {
        if (mixSourceRef.current !== source) return;
        try {
          source.disconnect();
        } catch {
          null;
        }
        mixSourceRef.current = null;
        if (mixFadeGain) mixFadeGain.gain.value = 0;
        reset_mix();
        glidePlaybackRateToUnity(handoffRate);
      }, (swapSeconds + 0.06) * 1000);
    },
    [audioContextRef, glidePlaybackRateToUnity, mediaFadeGainRef, mixFadeGainRef, reset_mix]
  );

  const load_buffer = useCallback(
    (nextItem: QueueItem): Promise<AudioBuffer> => {
      const loaded = preloadedBufferRef.current;
      if (loaded?.key === nextItem.key) return loaded.buffer;
      ensureGraph();
      const context = audioContextRef.current!;
      context.resume().catch(() => {});
      const buffer = getFileRef
        .current(nextItem.track)
        .then((file) => file.arrayBuffer())
        .then((data) => context.decodeAudioData(data));
      buffer.catch(() => {});
      preloadedBufferRef.current = { key: nextItem.key, buffer };
      return buffer;
    },
    [audioContextRef, ensureGraph]
  );

  const startCrossfade = useCallback(
    async (nextItem: QueueItem, requestedFade: number, audioDuration: number, mix: PendingMix) => {
      const attempt = ++mix_attempt_ref.current;
      crossfadeActiveRef.current = true;
      crossfadeTargetKeyRef.current = nextItem.key;
      setProgress(0);
      set_mix_phase('mixing');
      try {
        const mixFadeGain = ensureMixBus();
        const context = audioContextRef.current!;
        await context.resume().catch(() => {});
        const audioBuffer = await load_buffer(nextItem);
        if (mix_attempt_ref.current !== attempt) return;

        const leadSeconds = 0.06;
        const startTime = context.currentTime + leadSeconds;
        const outgoingPosition = audio.currentTime + leadSeconds - MEDIA_LATENCY;
        const fade = Math.min(requestedFade, audioDuration - outgoingPosition);
        if (!fits_incoming(audioBuffer.duration, fade)) pendingMixRef.current = null;
        if (!pendingMixRef.current || fade < MIN_FADE_SECONDS) {
          cancelCrossfade();
          return;
        }
        const plan = plan_crossfade(
          mix.outgoing,
          mix.incoming,
          outgoingPosition,
          fade,
          mix.status !== 'red'
        );

        const source = context.createBufferSource();
        source.buffer = audioBuffer;
        source.playbackRate.value = plan.playback_rate;
        source.connect(mixFadeGain);
        mixSourceRef.current = source;
        mixStartContextTimeRef.current = startTime;
        mixStartOffsetRef.current = plan.incoming_offset;
        mixRateRef.current = plan.playback_rate;
        mixFadeDurationRef.current = plan.fade_seconds;
        source.start(startTime, plan.incoming_offset);

        const mediaFadeGain = mediaFadeGainRef.current!;
        mediaFadeGain.gain.cancelScheduledValues(startTime);
        mediaFadeGain.gain.setValueCurveAtTime(FADE_CURVES.fade_out, startTime, plan.fade_seconds);
        mixFadeGain.gain.cancelScheduledValues(startTime);
        mixFadeGain.gain.setValueCurveAtTime(FADE_CURVES.fade_in, startTime, plan.fade_seconds);
      } catch (error) {
        console.error('Auto mix crossfade failed', error);
        if (mix_attempt_ref.current !== attempt) return;
        pendingMixRef.current = null;
        cancelCrossfade();
      }
    },
    [audio, audioContextRef, cancelCrossfade, ensureMixBus, load_buffer, mediaFadeGainRef]
  );

  const handleTimeUpdate = useCallback(
    (time: number) => {
      const context = audioContextRef.current;
      if (crossfadeActiveRef.current && context && mixStartContextTimeRef.current > 0) {
        const elapsed = context.currentTime - mixStartContextTimeRef.current;
        const fadeDuration = mixFadeDurationRef.current;
        setProgress(Math.min(1, Math.max(0, elapsed / fadeDuration)));
        if (!taken_over_ref.current && elapsed >= fadeDuration / 2) take_over();
      }
      const mix_playback = get_mix_playback();
      if (mix_playback) {
        setCurrentTime(mix_playback.time);
        setDuration(mix_playback.duration);
        return;
      }
      if (!holds_current()) return;
      setCurrentTime(time);

      if (!enabledRef.current || crossfadeActiveRef.current || stays_on_current_ref.current || audio.paused) return;
      const queue = queueRef.current;
      const nextItem = queue.items[queue.position + 1];
      const playing = queue.items[queue.position] ?? null;
      const audioDuration = playback_duration(audio.duration, playing?.track.duration ?? 0);
      const fadeSeconds = transitionDurationRef.current;
      const mix = pendingMixRef.current;
      if (
        !nextItem ||
        !mix ||
        mix.key !== nextItem.key ||
        audioDuration <= fadeSeconds ||
        !fits_incoming(nextItem.track.duration, fadeSeconds)
      ) {
        return;
      }
      const remaining = audioDuration - time;
      if (remaining < MIN_FADE_SECONDS) return;
      if (remaining <= fadeSeconds + 6) void load_buffer(nextItem);
      if (remaining <= fadeSeconds) void startCrossfade(nextItem, fadeSeconds, audioDuration, mix);
    },
    [
      audio,
      audioContextRef,
      get_mix_playback,
      holds_current,
      load_buffer,
      queueRef,
      setCurrentTime,
      setDuration,
      startCrossfade,
      take_over
    ]
  );

  const is_taken_over = useCallback(() => taken_over_ref.current, []);
  const waits_for_handoff = useCallback(() => taken_over_ref.current && !handoffPendingRef.current, []);

  const beginHandoff = useCallback(() => {
    const context = audioContextRef.current;
    const mediaFadeGain = mediaFadeGainRef.current;
    if (!context || !mediaFadeGain || !mixSourceRef.current) return false;
    if (taken_over_ref.current ? holds_current() : !take_over()) return false;
    mediaFadeGain.gain.cancelScheduledValues(context.currentTime);
    mediaFadeGain.gain.setValueAtTime(0, context.currentTime);
    handoffPendingRef.current = true;
    setProgress(1);
    set_mix_phase('switching');
    return true;
  }, [audioContextRef, holds_current, mediaFadeGainRef, take_over]);

  const consumeHandoff = useCallback(() => {
    const isHandoff = handoffPendingRef.current;
    handoffPendingRef.current = false;
    if (!isHandoff || !mixSourceRef.current) return null;
    return { rate: mixRateRef.current, position: mix_position };
  }, [mix_position]);

  const clearPendingMix = useCallback(() => {
    pendingMixRef.current = null;
  }, []);

  const currentKey = current?.key ?? null;
  const nextKey = queueRef.current.items[queueRef.current.position + 1]?.key ?? null;
  useEffect(() => {
    if (!crossfadeActiveRef.current) return;
    const taken_over = taken_over_ref.current;
    const target = crossfadeTargetKeyRef.current;
    if ((taken_over ? currentKey : nextKey) !== target || (stays_on_current && !taken_over)) {
      cancelCrossfade();
    }
  }, [currentKey, nextKey, stays_on_current, cancelCrossfade]);

  useEffect(() => {
    preloadedBufferRef.current = null;
    pendingMixRef.current = null;
    setBpm(null);
    if (!enabled || !current) {
      set_analysis_phase('idle');
      setColor(null);
      return;
    }
    const nextItem = queueRef.current.items[queueRef.current.position + 1];
    if (!nextItem) {
      set_analysis_phase('idle');
      setColor(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        set_analysis_phase('analyzing-current');
        const currentFile = await getFileRef.current(current.track);
        if (cancelled) return;
        const currentAnalysis = await analyze_track(current.track.id, currentFile);
        if (cancelled) return;

        set_analysis_phase('analyzing-next');
        const nextFile = await getFileRef.current(nextItem.track);
        if (cancelled) return;
        const nextAnalysis = await analyze_track(nextItem.track.id, nextFile);
        if (cancelled) return;

        const status = classify_mix(currentAnalysis, nextAnalysis);
        pendingMixRef.current = {
          key: nextItem.key,
          outgoing: currentAnalysis,
          incoming: nextAnalysis,
          status
        };
        setBpm({ current: currentAnalysis.bpm, next: nextAnalysis.bpm });
        setColor(status);
        set_analysis_phase('idle');
        toast.info(
          `auto mix: ${currentAnalysis.bpm} BPM (${Math.round(currentAnalysis.confidence * 100)}%) -> ` +
            `${nextAnalysis.bpm} BPM (${Math.round(nextAnalysis.confidence * 100)}%)`
        );
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          set_analysis_phase('idle');
          setColor(null);
          const reason = error instanceof Error ? error.message : String(error);
          toast.error(`bpm was not analyzed (${reason})`);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentKey, nextKey, enabled, current, queueRef]);

  const toggle = useCallback(() => {
    const next = !enabledRef.current;
    if (!next && !taken_over_ref.current) cancelCrossfade();
    saveAutoMix(next);
    setEnabled(next);
  }, [cancelCrossfade]);

  return {
    enabled,
    phase: mix_phase ?? analysis_phase,
    color,
    bpm,
    progress,
    crossfadeActiveRef,
    cancelCrossfade,
    follow_mix,
    finishHandoff,
    handleTimeUpdate,
    get_mix_playback,
    is_taken_over,
    waits_for_handoff,
    beginHandoff,
    consumeHandoff,
    clearPendingMix,
    toggle
  };
}
