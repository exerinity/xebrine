import { useEffect, useState } from 'react';
import { MAX_ANALYZE_SECONDS } from '../audio/track_analysis';
import { build_waveform, load_waveform } from '../audio/waveform';
import { useLibrary } from '../context/library_context';
import type { TrackMeta } from '../types';

const BUILD_DELAY_MS = 1000;

export type WaveformLevels = Float32Array | 'loading';

export function useWaveform(track: TrackMeta | null): WaveformLevels | null {
  const { getFile, permissionNeeded } = useLibrary();
  const [waveform, set_waveform] = useState<{ track_id: string; levels: WaveformLevels } | null>(null);
  const track_id = track?.id ?? null;

  useEffect(() => {
    if (!track || permissionNeeded || !(track.duration > 0 && track.duration <= MAX_ANALYZE_SECONDS)) return;
    let cancelled = false;
    void (async () => {
      try {
        const file = await getFile(track);
        let levels = await load_waveform(track.id, file);
        if (cancelled) return;
        if (!levels) {
          set_waveform({ track_id: track.id, levels: 'loading' });
          await new Promise((resolve) => window.setTimeout(resolve, BUILD_DELAY_MS));
          if (cancelled) return;
          levels = await build_waveform(track.id, file);
        }
        if (!cancelled) set_waveform({ track_id: track.id, levels });
      } catch (error) {
        if (cancelled) return;
        set_waveform(null);
        console.error('Could not build the waveform', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [track_id, permissionNeeded, getFile]);

  return waveform && waveform.track_id === track_id ? waveform.levels : null;
}
