import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode
} from 'react';
import type { PlaybackSource, QueueItem, TrackMeta } from '../../types';
import { initialQueue, makeItems, queueReducer } from '../../queue/reducer';
import { intelligentShuffle, jumble } from '../../queue/shuffle';
import { getRecentIds, pushRecent } from '../../queue/history';
import { pickAutoPlayTrack } from '../../queue/auto_play';
import { readCoverArt } from '../../management/metadata';
import { useLibrary } from '../../context/library_context';
import { useSettings } from '../../context/settings_context';
import { clamp, playback_duration } from '../../utils/format';
import { toast } from '../../utils/toast';
import { usePlayerAudioGraph } from './audio_graph';
import { useAutoMix } from './auto_mix';
import {
  AUTOPLAY_BLOCKED_MESSAGE,
  MAX_VOLUME,
  REMOTE_LOCK_MESSAGE,
  type PlayerContextValue,
  type RepeatMode
} from './types';
import {
  loadRepeat,
  loadVolume,
  saveRepeat,
  saveVolume
} from './storage';
import { stream_issue, type radio_station_record } from '../../api/radio_browser';
import { use_guess_playback } from './guess_playback';
import { use_radio_artwork } from './radio_artwork';
import { use_radio_playback } from './radio_playback';
import { useSleepTimer } from './sleep_timer';

const PlayerContext = createContext<PlayerContextValue | null>(null);
const DUCK_FACTOR = 0.25;
const DUCK_FADE_MS = 300;

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { getFile, tracks: library } = useLibrary();
  const libraryRef = useRef(library);
  libraryRef.current = library;
  const getFileRef = useRef(getFile);
  getFileRef.current = getFile;

  const { settings } = useSettings();
  const autoPlayRef = useRef(settings.autoPlay);
  autoPlayRef.current = settings.autoPlay;
  const autoPlayLevelRef = useRef(settings.autoPlayLevel);
  autoPlayLevelRef.current = settings.autoPlayLevel;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  if (!audioRef.current) {
    audioRef.current = new Audio();
    audioRef.current.preload = 'auto';
    audioRef.current.preservesPitch = false;
  }
  const audio = audioRef.current;

  const [state, dispatch] = useReducer(queueReducer, initialQueue);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [radio_station, set_radio_station] = useState<radio_station_record | null>(null);
  const radio_ref = useRef(radio_station);
  radio_ref.current = radio_station;

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(loadVolume);
  const [ducking, setDucking] = useState(false);
  const duckingRef = useRef(ducking);
  duckingRef.current = ducking;
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(loadRepeat);
  const repeatRef = useRef(repeatMode);
  repeatRef.current = repeatMode;
  const [artworkUrl, setArtworkUrl] = useState<string | null>();
  const [loadError, setLoadError] = useState<string | null>(null);

  const autoplayRef = useRef(false);
  const srcUrlRef = useRef<string | null>(null);
  const artUrlRef = useRef<string | null>(null);
  const loaded_key_ref = useRef<string | null>(null);
  const artwork_key_ref = useRef<string | null>(null);
  const start_time_ref = useRef<{ key: string; time: number } | null>(null);
  const [load_id, set_load_id] = useState(0);

  const audioGraph = usePlayerAudioGraph(audio, volume, {
    enabled: settings.eqEnabled,
    bands: settings.eqBands,
    preamp: settings.eqPreamp,
    intensity: settings.eqIntensity
  });
  const {
    audioContextRef: audioCtxRef,
    reset_media_fade,
    clearRateGlide,
    applyVolume,
    fadeVolumeTo,
    getAnalyser
  } = audioGraph;

  const [remoteLocked, setRemoteLockedState] = useState(false);
  const remoteLockedRef = useRef(remoteLocked);
  remoteLockedRef.current = remoteLocked;

  function autoPlayNext(): boolean {
    if (!autoPlayRef.current || remoteLockedRef.current) return false;
    const s = stateRef.current;
    const finished = s.items[s.position]?.track;
    if (!finished) return false;
    const pick = pickAutoPlayTrack(
      libraryRef.current,
      finished,
      autoPlayLevelRef.current,
      getRecentIds()
    );
    if (!pick) return false;
    autoplayRef.current = true;
    dispatch({ type: 'ENQUEUE_END', items: makeItems([pick]) });
    dispatch({ type: 'ADVANCE', delta: 1 });
    return true;
  }

  function refuseWhenLocked(): boolean {
    if (!remoteLockedRef.current) return false;
    toast.warning(REMOTE_LOCK_MESSAGE);
    return true;
  }

  function toast_enqueued(tracks: TrackMeta[]) {
    if (tracks.length === 0) return;
    toast.success(`Enqueued ${tracks.length === 1 ? tracks[0].title : `${tracks.length} tracks`}`, 2000);
  }

  function catch_autoplay_blocked(error: unknown) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      toast.warning(AUTOPLAY_BLOCKED_MESSAGE);
    }
  }

  function set_source(file: File) {
    const url = URL.createObjectURL(file);
    if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
    srcUrlRef.current = url;
    audio.src = url;
  }

  function set_artwork(art: Blob | null | undefined, key: string | null = null) {
    if (artUrlRef.current) URL.revokeObjectURL(artUrlRef.current);
    artUrlRef.current = art ? URL.createObjectURL(art) : null;
    artwork_key_ref.current = key;
    setArtworkUrl(art === undefined ? undefined : artUrlRef.current);
  }

  const { guess, guess_ref, play_guess_clip, replay_guess_clip, reveal_guess, end_guess } = use_guess_playback({
    audio,
    audioGraph,
    getFile,
    set_source,
    set_artwork,
    catch_autoplay_blocked
  });
  const guessing = guess !== null;

  function outside_queue(): boolean {
    return radio_ref.current !== null || guess_ref.current !== null;
  }

  const {
    mode: sleepTimerMode,
    remaining: sleepTimerRemaining,
    batteryLevel: sleepTimerBatteryLevel,
    finished: sleepTimerFinished,
    stops_after_current: sleep_timer_stops_after_current,
    setTimer: setSleepTimer,
    handleSongEnded: handleSleepTimerSongEnded,
    cancel: cancelSleepTimer,
    dismissFinished: dismissSleepTimerFinished
  } = useSleepTimer(audio);

  const current = radio_station || guessing ? null : state.items[state.position] ?? null;
  const currentKey = current?.key ?? null;
  const {
    enabled: autoMixEnabled,
    phase: autoMixPhase,
    color: autoMixColor,
    bpm: autoMixBpm,
    progress: autoMixProgress,
    crossfadeActiveRef,
    cancelCrossfade,
    follow_mix,
    finishHandoff,
    handleTimeUpdate: handleAutoMixTimeUpdate,
    get_mix_playback,
    is_taken_over,
    waits_for_handoff,
    beginHandoff: beginAutoMixHandoff,
    consumeHandoff: consumeAutoMixHandoff,
    clearPendingMix,
    toggle: toggle_auto_mix_local
  } = useAutoMix({
    audio,
    audioGraph,
    current,
    getFile,
    queueRef: stateRef,
    loaded_key_ref,
    repeatMode,
    stops_after_current: sleep_timer_stops_after_current,
    transitionDuration: settings.autoMixDuration,
    setCurrentTime,
    setDuration,
    on_take_over: () => {
      handleSleepTimerSongEnded(false);
      dispatch({ type: 'ADVANCE', delta: 1 });
    }
  });

  function keeps_playing(): boolean {
    return !audio.paused || (is_taken_over() && audio.ended);
  }

  const radio_artwork = use_radio_artwork(radio_station);
  const displayArtworkUrl = radio_station ? radio_artwork : guess && !guess.album ? null : artworkUrl;

  const radio_connecting = use_radio_playback(audio, radio_station, setLoadError);

  const [justPlayed, setJustPlayed] = useState<QueueItem | null>(null);
  const lastCurrentRef = useRef<QueueItem | null>(null);
  useEffect(() => {
    setJustPlayed(lastCurrentRef.current);
    lastCurrentRef.current = current;
  }, [currentKey]);

  useEffect(() => {
    if (radio_station || !current) return;
    setDuration(playback_duration(loaded_key_ref.current === currentKey ? audio.duration : 0, current.track.duration));
  }, [currentKey, radio_station, current, audio]);

  useEffect(() => {
    const onTime = () => {
      if (outside_queue()) return;
      const t = audio.currentTime;
      handleAutoMixTimeUpdate(t);
    };
    const onDuration = () => {
      if (outside_queue()) return;
      if (is_taken_over()) return;
      const playing = stateRef.current.items[stateRef.current.position] ?? null;
      setDuration(playback_duration(audio.duration, playing?.track.duration ?? 0));
    };
    const onPlay = () => {
      setIsPlaying(true);
      audioCtxRef.current?.resume().catch(() => {});
    };
    const onPause = () => {
      setIsPlaying(false);
      if (crossfadeActiveRef.current && !audio.ended) audioCtxRef.current?.suspend().catch(() => {});
    };
    const onEnded = () => {
      if (outside_queue()) { setIsPlaying(false); return; }
      if (beginAutoMixHandoff()) {
        autoplayRef.current = true;
        set_load_id((id) => id + 1);
        return;
      }
      if (crossfadeActiveRef.current) cancelCrossfade();
      const s = stateRef.current;
      if (handleSleepTimerSongEnded(s.position + 1 >= s.items.length)) return;
      if (s.position + 1 < s.items.length) {
        autoplayRef.current = true;
        dispatch({ type: 'ADVANCE', delta: 1 });
      } else if (repeatRef.current === 'all' && s.items.length > 0) {
        autoplayRef.current = true;
        if (s.position === 0) {
          audio.currentTime = 0;
          audio.play().catch(catch_autoplay_blocked);
        } else {
          dispatch({ type: 'JUMP', index: 0 });
        }
      } else if (autoPlayNext()) {
        return;
      } else {
        setIsPlaying(false);
      }
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('durationchange', onDuration);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('durationchange', onDuration);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [audio, handleSleepTimerSongEnded]);

  useEffect(() => {
    if (!isPlaying || !settings.preventExit) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isPlaying, settings.preventExit]);

  useEffect(() => {
    fadeVolumeTo(volume * (ducking ? DUCK_FACTOR : 1), DUCK_FADE_MS);
    saveVolume(volume);
  }, [audio, volume, ducking]);

  useEffect(() => {
    audio.loop = !radio_station && repeatMode === 'one' && !is_taken_over();
    saveRepeat(repeatMode);
  }, [audio, repeatMode, radio_station]);

  useEffect(() => {
    if (radio_station || guessing) {
      loaded_key_ref.current = null;
      setCurrentTime(0);
      setDuration(0);
      return;
    }
    setLoadError(null);
    if (!current) {
      loaded_key_ref.current = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
      srcUrlRef.current = null;
      set_artwork(null);
      return;
    }
    let cancelled = false;
    const { key, track } = current;
    if (!artUrlRef.current && artwork_key_ref.current !== key) set_artwork(undefined);
    const waiting = waits_for_handoff();
    const join_mix = async (rate: number, position: () => number) => {
      clearRateGlide();
      audio.playbackRate = rate;
      audio.currentTime = position();
      setCurrentTime(position());
      audioCtxRef.current?.resume().catch(() => {});
      try {
        await audio.play();
        if (!cancelled) await follow_mix(position);
      } catch (error) {
        catch_autoplay_blocked(error);
      }
      if (!cancelled) finishHandoff(rate);
    };
    const load_media = (file: File) => {
      const handoff = consumeAutoMixHandoff();
      const start_time = start_time_ref.current?.key === key ? start_time_ref.current.time : 0;
      start_time_ref.current = null;
      loaded_key_ref.current = key;
      set_source(file);
      audio.loop = repeatRef.current === 'one';

      if (handoff) {
        void join_mix(handoff.rate, handoff.position);
        return;
      }
      clearRateGlide();
      audio.playbackRate = 1;
      if (start_time > 0) audio.currentTime = start_time;
      setCurrentTime(start_time);
      reset_media_fade();
      if (autoplayRef.current) {
        audioCtxRef.current?.resume().catch(() => {});
        audio.play().catch(catch_autoplay_blocked);
      }
    };
    (async () => {
      try {
        const file = await getFileRef.current(track);
        if (cancelled || outside_queue()) return;
        if (!waiting) load_media(file);
        if (artwork_key_ref.current === key) return;
        pushRecent(track.id);
        const art = await readCoverArt(file).catch(() => null);
        if (cancelled) return;
        set_artwork(art, key);
      } catch {
        if (!cancelled) {
          if (!waiting) cancelCrossfade();
          if (!artUrlRef.current) set_artwork(null);
          setLoadError(`Could not open ${track.title}`);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentKey, radio_station, guessing, load_id]);

  const get_playback_time = useCallback((): number => {
    const mix = get_mix_playback();
    if (mix) return mix.time;
    const key = stateRef.current.items[stateRef.current.position]?.key;
    if (!key || loaded_key_ref.current === key) return audio.currentTime;
    return start_time_ref.current?.key === key ? start_time_ref.current.time : 0;
  }, [audio, get_mix_playback]);

  function seek_to(time: number) {
    const key = stateRef.current.items[stateRef.current.position]?.key;
    if (key && loaded_key_ref.current !== key) {
      if (is_taken_over()) {
        autoplayRef.current = keeps_playing();
        cancelCrossfade();
        set_load_id((id) => id + 1);
      }
      start_time_ref.current = { key, time };
    } else {
      cancelCrossfade();
      audio.currentTime = time;
    }
    setCurrentTime(time);
  }

  const playNow = useCallback((tracks: TrackMeta[], startIndex = 0, source?: PlaybackSource) => {
    if (refuseWhenLocked()) return;
    radio_ref.current = null;
    set_radio_station(null);
    end_guess();
    cancelCrossfade();
    autoplayRef.current = true;
    dispatch({ type: 'SET', items: makeItems(tracks, source), position: startIndex });
  }, []);

  const enqueueNext = useCallback((tracks: TrackMeta[], source?: PlaybackSource) => {
    if (refuseWhenLocked()) return;
    dispatch({ type: 'ENQUEUE_NEXT', items: makeItems(tracks, source) });
    toast_enqueued(tracks);
  }, []);

  const enqueueEnd = useCallback((tracks: TrackMeta[], source?: PlaybackSource) => {
    if (refuseWhenLocked()) return;
    dispatch({ type: 'ENQUEUE_END', items: makeItems(tracks, source) });
    toast_enqueued(tracks);
  }, []);

  const removeAt = useCallback(
    (index: number) => {
      if (remoteLockedRef.current) return;
      if (index === stateRef.current.position) autoplayRef.current = keeps_playing();
      dispatch({ type: 'REMOVE', index });
    },
    [audio]
  );

  const removeAbove = useCallback(
    (index: number) => {
      if (remoteLockedRef.current || index <= 0) return;
      if (stateRef.current.position < index) autoplayRef.current = keeps_playing();
      dispatch({ type: 'REMOVE_ABOVE', index });
    },
    [audio]
  );

  const removeBelow = useCallback(
    (index: number) => {
      if (remoteLockedRef.current || index >= stateRef.current.items.length - 1) return;
      if (stateRef.current.position > index) autoplayRef.current = keeps_playing();
      dispatch({ type: 'REMOVE_BELOW', index });
    },
    [audio]
  );

  const move = useCallback((from: number, to: number) => {
    if (remoteLockedRef.current) return;
    dispatch({ type: 'MOVE', from, to });
  }, []);

  const jumpTo = useCallback(
    (index: number) => {
      if (refuseWhenLocked()) return;
      if (outside_queue()) {
        radio_ref.current = null;
        set_radio_station(null);
        end_guess();
        autoplayRef.current = true;
        dispatch({ type: 'JUMP', index });
        return;
      }
      if (index === stateRef.current.position) {
        seek_to(0);
        autoplayRef.current = true;
        audioCtxRef.current?.resume().catch(() => {});
        audio.play().catch(() => {});
        return;
      }
      cancelCrossfade();
      autoplayRef.current = true;
      dispatch({ type: 'JUMP', index });
    },
    [audio]
  );

  const next = useCallback(() => {
    if (remoteLockedRef.current || outside_queue()) return;
    const s = stateRef.current;
    const at_end = s.position + 1 >= s.items.length;
    if (at_end && (repeatRef.current === 'off' || s.items.length === 0)) return;
    autoplayRef.current = keeps_playing();
    if (at_end && s.position === 0) {
      seek_to(0);
      return;
    }
    cancelCrossfade();
    dispatch(at_end ? { type: 'JUMP', index: 0 } : { type: 'ADVANCE', delta: 1 });
  }, [audio]);

  const prev = useCallback(() => {
    if (remoteLockedRef.current || outside_queue()) return;
    if (get_playback_time() > 3 || stateRef.current.position <= 0) {
      seek_to(0);
      return;
    }
    autoplayRef.current = keeps_playing();
    cancelCrossfade();
    dispatch({ type: 'ADVANCE', delta: -1 });
  }, [audio]);

  const play_radio = useCallback((station: radio_station_record) => {
    if (refuseWhenLocked()) return;
    const issue = stream_issue(station);
    if (issue) { toast.warning(issue); return; }
    end_guess();
    autoplayRef.current = false;
    cancelCrossfade();
    clearPendingMix();
    audio.pause();
    clearRateGlide();
    reset_media_fade();
    audioCtxRef.current?.resume().catch(() => {});
    radio_ref.current = station;
    set_radio_station({ ...station });
  }, [audio, cancelCrossfade, clearPendingMix, clearRateGlide, reset_media_fade]);

  const toggleAutoMix = useCallback(() => {
    if (!outside_queue()) toggle_auto_mix_local();
  }, [toggle_auto_mix_local]);

  const togglePlay = useCallback(() => {
    if (refuseWhenLocked()) return;
    if (radio_ref.current) {
      if (audio.paused) {
        audioCtxRef.current?.resume().catch(() => {});
        set_radio_station({ ...radio_ref.current });
      } else audio.pause();
      return;
    }
    if (guess_ref.current ? !guess_ref.current.listening : !stateRef.current.items[stateRef.current.position]) return;
    if (audio.paused) {
      audioCtxRef.current?.resume().catch(() => {});
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [audio]);

  const seek = useCallback(
    (time: number) => {
      if (outside_queue()) return;
      if (remoteLockedRef.current) return;
      const limit = get_mix_playback()?.duration ?? audio.duration;
      seek_to(clamp(time, 0, Number.isFinite(limit) ? limit : time));
    },
    [audio]
  );

  const toggleShuffle = useCallback(() => {
    if (remoteLockedRef.current || outside_queue()) return;
    const s = stateRef.current;
    if (s.shuffled) {
      dispatch({ type: 'UNSHUFFLE' });
    } else {
      const upcoming = s.items.slice(s.position + 1);
      const shuffledUpcoming = intelligentShuffle(
        upcoming,
        (item) => ({ id: item.track.id, artist: item.track.artist }),
        getRecentIds()
      );
      dispatch({ type: 'APPLY_SHUFFLE', upcoming: shuffledUpcoming });
    }
  }, []);

  const jumbleQueue = useCallback(() => {
    if (remoteLockedRef.current || outside_queue()) return;
    dispatch({ type: 'JUMBLE', items: jumble(stateRef.current.items) });
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = clamp(v, 0, MAX_VOLUME);
    applyVolume(clamped * (duckingRef.current ? DUCK_FACTOR : 1));
    if (!audio.paused) audioCtxRef.current?.resume().catch(() => {});
    setVolumeState(clamped);
  }, []);

  const duckVolume = useCallback((duck: boolean) => {
    setDucking(duck);
  }, []);

  const cycleRepeat = useCallback(() => {
    if (remoteLockedRef.current || outside_queue()) return;
    setRepeatMode((mode) => (mode === 'off' ? 'all' : mode === 'all' ? 'one' : 'off'));
  }, []);

  const clearQueue = useCallback(() => {
    cancelCrossfade();
    autoplayRef.current = false;
    dispatch({ type: 'CLEAR' });
  }, []);

  const clearOthers = useCallback(() => {
    if (remoteLockedRef.current) return;
    dispatch({ type: 'KEEP_CURRENT' });
  }, []);

  const stop_and_clear = useCallback(() => {
    radio_ref.current = null;
    set_radio_station(null);
    end_guess();
    cancelCrossfade();
    autoplayRef.current = false;
    audio.pause();
    dispatch({ type: 'CLEAR' });
  }, [audio]);

  const setRemoteLocked = useCallback(
    (locked: boolean) => {
      setRemoteLockedState(locked);
      remoteLockedRef.current = locked;
      if (locked) stop_and_clear();
    },
    [stop_and_clear]
  );

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue: state.items,
      position: state.position,
      current,
      isPlaying,
      currentTime,
      duration,
      volume,
      shuffled: state.shuffled,
      repeatMode,
      artworkUrl: displayArtworkUrl ?? null,
      artwork_loading: displayArtworkUrl === undefined,
      loadError,
      audioRef,
      justPlayed,
      playNow,
      enqueueNext,
      enqueueEnd,
      removeAt,
      removeAbove,
      removeBelow,
      move,
      jumpTo,
      next,
      prev,
      togglePlay,
      play_radio,
      radio_station,
      radio_connecting,
      guess,
      play_guess_clip,
      replay_guess_clip,
      reveal_guess,
      end_guess,
      stop_and_clear,
      seek,
      get_playback_time,
      setVolume,
      duckVolume,
      toggleShuffle,
      jumbleQueue,
      cycleRepeat,
      clearQueue,
      clearOthers,
      getAnalyser,
      autoMixEnabled: !radio_station && !guess && autoMixEnabled,
      autoMixPhase,
      autoMixColor,
      autoMixBpm,
      autoMixProgress,
      toggleAutoMix,
      sleepTimerMode,
      sleepTimerRemaining,
      sleepTimerBatteryLevel,
      sleepTimerFinished,
      sleep_timer_stops_after_current,
      setSleepTimer,
      cancelSleepTimer,
      dismissSleepTimerFinished,
      remoteLocked,
      setRemoteLocked
    }),
    [
      state,
      current,
      isPlaying,
      currentTime,
      duration,
      volume,
      repeatMode,
      displayArtworkUrl,
      loadError,
      justPlayed,
      playNow,
      enqueueNext,
      enqueueEnd,
      removeAt,
      removeAbove,
      removeBelow,
      move,
      jumpTo,
      next,
      prev,
      togglePlay,
      play_radio,
      radio_station,
      radio_connecting,
      guess,
      play_guess_clip,
      replay_guess_clip,
      reveal_guess,
      end_guess,
      stop_and_clear,
      seek,
      get_playback_time,
      setVolume,
      duckVolume,
      toggleShuffle,
      jumbleQueue,
      cycleRepeat,
      clearQueue,
      clearOthers,
      getAnalyser,
      autoMixEnabled,
      autoMixPhase,
      autoMixColor,
      autoMixBpm,
      autoMixProgress,
      toggleAutoMix,
      sleepTimerMode,
      sleepTimerRemaining,
      sleepTimerBatteryLevel,
      sleepTimerFinished,
      sleep_timer_stops_after_current,
      setSleepTimer,
      cancelSleepTimer,
      dismissSleepTimerFinished,
      remoteLocked,
      setRemoteLocked
    ]
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}
