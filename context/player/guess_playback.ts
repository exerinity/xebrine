import { useCallback, useRef, useState } from 'react';
import { readCoverArt } from '../../management/metadata';
import type { TrackMeta } from '../../types';
import type { PlayerAudioGraph } from './audio_graph';
import type { GuessState } from './types';

interface UseGuessPlaybackOptions {
  audio: HTMLAudioElement;
  audioGraph: PlayerAudioGraph;
  getFile(track: TrackMeta): Promise<File>;
  set_source(file: File): void;
  set_artwork(art: Blob | null | undefined): void;
  catch_autoplay_blocked(error: unknown): void;
}

export function use_guess_playback({
  audio,
  audioGraph,
  getFile,
  set_source,
  set_artwork,
  catch_autoplay_blocked
}: UseGuessPlaybackOptions) {
  const { audioContextRef, clearRateGlide, reset_media_fade } = audioGraph;
  const getFileRef = useRef(getFile);
  getFileRef.current = getFile;
  const [guess, set_guess_state] = useState<GuessState | null>(null);
  const guess_ref = useRef(guess);
  const attempt_ref = useRef(0);
  const stop_clip_ref = useRef<(() => void) | null>(null);
  const replay_clip_ref = useRef<(() => void) | null>(null);

  const set_guess = useCallback((next: GuessState | null) => {
    guess_ref.current = next;
    set_guess_state(next);
  }, []);

  const update_guess = useCallback((fields: Partial<GuessState>) => {
    if (guess_ref.current) set_guess({ ...guess_ref.current, ...fields });
  }, []);

  const play_guess_clip = useCallback(
    async (track: TrackMeta, seconds: number): Promise<boolean> => {
      stop_clip_ref.current?.();
      const attempt = ++attempt_ref.current;
      set_guess({ listening: false });
      set_artwork(undefined);
      audioContextRef.current?.resume().catch(() => {});
      const file = await getFileRef.current(track).catch(() => null);
      if (attempt !== attempt_ref.current) return false;
      if (!file) {
        set_artwork(null);
        throw new Error('Could not open the song');
      }
      void readCoverArt(file).catch(() => null).then((art) => {
        if (attempt === attempt_ref.current) set_artwork(art);
      });
      clearRateGlide();
      reset_media_fade();
      audio.playbackRate = 1;
      audio.loop = false;

      return new Promise<boolean>((resolve, reject) => {
        const listeners = new AbortController();
        const { signal } = listeners;
        let end = 0;
        let timer = 0;
        const hold = () => window.clearTimeout(timer);
        const rest = () => {
          hold();
          audio.pause();
          update_guess({ listening: false });
        };
        const close = () => {
          rest();
          listeners.abort();
          stop_clip_ref.current = null;
          replay_clip_ref.current = null;
        };
        const finish = () => {
          rest();
          resolve(true);
        };
        const follow = () => {
          hold();
          const left = end - audio.currentTime;
          if (left > 0) timer = window.setTimeout(follow, left * 1000);
          else finish();
        };
        const begin = () => {
          const length = Math.min(audio.duration, track.duration);
          const start = Math.random() * Math.max(0, length - seconds);
          end = start + seconds;
          replay_clip_ref.current = () => {
            audio.currentTime = start;
            update_guess({ listening: true });
            audio.play().catch(catch_autoplay_blocked);
          };
          replay_clip_ref.current();
        };
        const fail = () => {
          close();
          reject(new Error('Could not play the clip'));
        };
        stop_clip_ref.current = () => {
          close();
          resolve(false);
        };
        set_source(file);
        audio.addEventListener('loadedmetadata', begin, { once: true, signal });
        audio.addEventListener('playing', follow, { signal });
        audio.addEventListener('waiting', hold, { signal });
        audio.addEventListener('pause', hold, { signal });
        audio.addEventListener('ended', finish, { signal });
        audio.addEventListener('error', fail, { signal });
      });
    },
    [audio]
  );

  const replay_guess_clip = useCallback(() => replay_clip_ref.current?.(), []);

  const end_guess = useCallback(() => {
    if (!guess_ref.current) return;
    attempt_ref.current++;
    stop_clip_ref.current?.();
    set_artwork(null);
    set_guess(null);
  }, []);

  return { guess, guess_ref, play_guess_clip, replay_guess_clip, reveal_guess: update_guess, end_guess };
}
