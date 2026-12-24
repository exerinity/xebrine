import { useEffect, useState } from 'react';
import { dbGet } from '../management/db';
import { subscribeLyricsChanges } from '../management/stored_lyrics';
import type { StoredLyrics } from '../types';
import { isInstrumentalLyrics } from '../utils/lyrics';

export function use_instrumental(track_id: string | null): boolean {
  const [instrumental, set_instrumental] = useState(false);

  useEffect(() => {
    set_instrumental(false);
    if (!track_id) return;
    let settled = false;
    const unsubscribe = subscribeLyricsChanges((change) => {
      if (change.trackId !== track_id) return;
      settled = true;
      set_instrumental(isInstrumentalLyrics(change.lyrics));
    });
    dbGet<StoredLyrics>('lyrics', track_id).then(
      (stored) => {
        if (!settled) set_instrumental(isInstrumentalLyrics(stored?.lyrics ?? null));
      },
      () => {}
    );
    return () => {
      settled = true;
      unsubscribe();
    };
  }, [track_id]);

  return instrumental;
}
