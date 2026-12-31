import type { radio_station_record } from '../../api/radio_browser';
import type { RefObject } from 'react';
import type { PlaybackSource, QueueItem, TrackMeta } from '../../types';
import type { SleepTimerMode, SleepTimerSelection } from './sleep_timer';

export type RepeatMode = 'off' | 'all' | 'one';
export type AutoMixPhase = 'idle' | 'analyzing-current' | 'analyzing-next' | 'mixing' | 'switching';
export type AutoMixColor = 'green' | 'orange' | 'red' | null;

export interface AutoMixBpm {
  current: number;
  next: number;
}

export type GuessReveal = Partial<Pick<TrackMeta, 'title' | 'artist' | 'album'>>;

export interface GuessState extends GuessReveal {
  listening: boolean;
}

export interface PlayerContextValue {
  queue: QueueItem[];
  position: number;
  current: QueueItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffled: boolean;
  repeatMode: RepeatMode;
  artworkUrl: string | null;
  artwork_loading: boolean;
  loadError: string | null;
  audioRef: RefObject<HTMLAudioElement | null>;
  justPlayed: QueueItem | null;
  playNow(tracks: TrackMeta[], startIndex?: number, source?: PlaybackSource): void;
  enqueueNext(tracks: TrackMeta[], source?: PlaybackSource): void;
  enqueueEnd(tracks: TrackMeta[], source?: PlaybackSource): void;
  removeAt(index: number): void;
  removeAbove(index: number): void;
  removeBelow(index: number): void;
  move(from: number, to: number): void;
  jumpTo(index: number): void;
  next(): void;
  prev(): void;
  togglePlay(): void;
  radio_station: radio_station_record | null;
  radio_connecting: boolean;
  play_radio(station: radio_station_record): void;
  guess: GuessState | null;
  play_guess_clip(track: TrackMeta, seconds: number): Promise<boolean>;
  replay_guess_clip(): void;
  reveal_guess(fields: GuessReveal): void;
  end_guess(): void;
  stop_and_clear(): void;
  seek(time: number): void;
  get_playback_time(): number;
  setVolume(volume: number): void;
  duckVolume(ducking: boolean): void;
  toggleShuffle(): void;
  jumbleQueue(): void;
  cycleRepeat(): void;
  clearQueue(): void;
  clearOthers(): void;
  getAnalyser(): AnalyserNode;
  autoMixEnabled: boolean;
  autoMixPhase: AutoMixPhase;
  autoMixColor: AutoMixColor;
  autoMixBpm: AutoMixBpm | null;
  autoMixProgress: number | null;
  toggleAutoMix(): void;
  sleepTimerMode: SleepTimerMode;
  sleepTimerRemaining: number;
  sleepTimerBatteryLevel: number | null;
  sleepTimerFinished: boolean;
  sleep_timer_stops_after_current: boolean;
  setSleepTimer(selection: SleepTimerSelection): void;
  cancelSleepTimer(): void;
  dismissSleepTimerFinished(): void;
  remoteLocked: boolean;
  setRemoteLocked(locked: boolean): void;
}

export const REMOTE_LOCK_MESSAGE = 'Playback disabled during remote controlling';
export const AUTOPLAY_BLOCKED_MESSAGE = 'Autoplay was blocked, please press play when you are ready';
export const MAX_VOLUME = 1.5;
