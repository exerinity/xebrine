import { fetchLyrics, type LrclibMode } from '../api/lrclib';
import { fetchUnisonLyrics } from '../api/unison';
import type { LyricsSource, Settings } from '../context/settings_context';
import type { Lyrics, StoredLyrics, TrackMeta } from '../types';
import { lyricsIsWordSync } from '../utils/lyrics';
import { is_online } from '../utils/online_status';
import { dbGet } from './db';
import { isLyricsNotFound, markLyricsNotFound, saveLyrics } from './stored_lyrics';

export const LYRICS_FALLBACK_DELAY_MS = 2000;

type LyricsPreferences = Pick<
  Settings,
  'lyricsSource' | 'lyricsMode' | 'lyricsTryOtherOnNotFound' | 'lyricsAvoidWbw'
>;

export function alternateLyricsSource(source: LyricsSource): LyricsSource {
  return source === 'unison' ? 'lrclib' : 'unison';
}

export async function fetchProviderLyrics(
  source: LyricsSource,
  target: TrackMeta,
  mode: LrclibMode,
  signal: AbortSignal,
  avoidWbw: boolean
): Promise<Lyrics | null> {
  const found =
    source === 'unison'
      ? await fetchUnisonLyrics(target, mode, signal, avoidWbw)
      : await fetchLyrics(target, mode, signal, avoidWbw);
  return found ? { ...found, match: mode } : null;
}

export function storedLyricsMatch(
  stored: StoredLyrics,
  primary: LyricsSource,
  mode: LrclibMode,
  tryOther: boolean,
  avoidWbw: boolean
): boolean {
  if (stored.lyrics.source === 'file') return true;
  if (stored.lyrics.match !== mode) return false;
  if (avoidWbw && lyricsIsWordSync(stored.lyrics)) return false;
  if (stored.lyrics.source === primary) return true;
  return tryOther && stored.lyrics.source === alternateLyricsSource(primary);
}

export function waitMs(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timeout);
      reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export async function prefetch_lyrics(
  target: TrackMeta,
  { lyricsSource, lyricsMode, lyricsTryOtherOnNotFound, lyricsAvoidWbw }: LyricsPreferences,
  signal: AbortSignal
): Promise<void> {
  const lookup = {
    source: lyricsSource,
    match: lyricsMode,
    tryOther: lyricsTryOtherOnNotFound,
    avoidWbw: lyricsAvoidWbw
  };
  const stored = await dbGet<StoredLyrics>('lyrics', target.id);
  if (signal.aborted || !is_online() || isLyricsNotFound(target.id, lookup)) return;
  if (stored && storedLyricsMatch(stored, lyricsSource, lyricsMode, lyricsTryOtherOnNotFound, lyricsAvoidWbw)) return;
  let found = await fetchProviderLyrics(lyricsSource, target, lyricsMode, signal, lyricsAvoidWbw);
  if (!found && lyricsTryOtherOnNotFound) {
    await waitMs(LYRICS_FALLBACK_DELAY_MS, signal);
    found = await fetchProviderLyrics(
      alternateLyricsSource(lyricsSource),
      target,
      lyricsMode,
      signal,
      lyricsAvoidWbw
    );
  }
  if (signal.aborted) return;
  if (found) await saveLyrics(target.id, found);
  else markLyricsNotFound(target.id, lookup);
}
