import { useEffect } from 'react';
import { usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import type { QueueItem } from '../types';
import { use_online } from './online_status';

const PREFETCH_SECONDS = 30;

export function use_next_item(): QueueItem | null {
  const { queue, position, current, repeatMode, sleep_timer_stops_after_current } = usePlayer();
  if (!current || repeatMode === 'one' || sleep_timer_stops_after_current) return null;
  const next_item = queue[position + 1] ?? (repeatMode === 'all' ? queue[0] : null);
  return next_item && next_item.track.id !== current.track.id ? next_item : null;
}

export function use_lyrics_prefetch(): void {
  const { duration, get_playback_time, autoMixEnabled } = usePlayer();
  const { settings } = useSettings();
  const online = use_online();
  const next_track = use_next_item()?.track;
  const change_time = duration - (autoMixEnabled ? settings.autoMixDuration / 2 : 0);
  const near_end = duration > 0 && change_time - get_playback_time() <= PREFETCH_SECONDS;

  useEffect(() => {
    if (!settings.lyricsPrefetchNext || !online || !near_end || !next_track) return;
    const controller = new AbortController();
    import('../management/lyrics_lookup')
      .then(({ prefetch_lyrics }) => prefetch_lyrics(next_track, settings, controller.signal))
      .catch(() => {});
    return () => controller.abort();
  }, [
    next_track?.id,
    near_end,
    online,
    settings.lyricsPrefetchNext,
    settings.lyricsSource,
    settings.lyricsMode,
    settings.lyricsTryOtherOnNotFound,
    settings.lyricsAvoidWbw
  ]);
}
