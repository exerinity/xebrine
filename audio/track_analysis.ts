import { dbGet, dbPut } from '../management/db';
import type { TrackAnalysis } from './bpm_types';

const ANALYSIS_VERSION = 1;
const ANALYSIS_SAMPLE_RATE = 22050;
export const MAX_ANALYZE_SECONDS = 900;

interface StoredAnalysis extends TrackAnalysis {
  track_id: string;
  version: number;
  size: number;
  modified: number;
}

interface AnalyzeResponse {
  id: number;
  ok: boolean;
  bpm?: number;
  confidence?: number;
  beats?: number[];
  error?: string;
}

interface PendingAnalysis {
  resolve: (result: TrackAnalysis) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let next_id = 1;
const pending = new Map<number, PendingAnalysis>();

function get_worker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./bpm_worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<AnalyzeResponse>) => {
      const { id, ok, bpm, confidence, beats, error } = event.data;
      const analysis = pending.get(id);
      if (!analysis) return;
      pending.delete(id);
      if (ok && bpm !== undefined && confidence !== undefined) {
        analysis.resolve({ bpm, confidence, beats: beats ?? [] });
      } else {
        analysis.reject(new Error(error ?? 'unknown BPM analysis error'));
      }
    };
  }
  return worker;
}

export async function decode_mono(file: File): Promise<Float32Array> {
  const array_buffer = await file.arrayBuffer();
  const context = new OfflineAudioContext(1, 1, ANALYSIS_SAMPLE_RATE);
  const audio_buffer = await context.decodeAudioData(array_buffer);
  const length = Math.min(
    audio_buffer.length,
    Math.floor(audio_buffer.sampleRate * MAX_ANALYZE_SECONDS)
  );
  if (audio_buffer.numberOfChannels === 1) {
    return audio_buffer.getChannelData(0).slice(0, length);
  }

  const mono = new Float32Array(length);
  for (let channel = 0; channel < audio_buffer.numberOfChannels; channel++) {
    const data = audio_buffer.getChannelData(channel);
    for (let index = 0; index < length; index++) {
      mono[index] += data[index] / audio_buffer.numberOfChannels;
    }
  }
  return mono;
}

export async function analyze_track(
  track_id: string,
  file: File
): Promise<TrackAnalysis> {
  const stored = await dbGet<StoredAnalysis>('analysis', track_id).catch(() => undefined);
  if (
    stored?.version === ANALYSIS_VERSION &&
    stored.size === file.size &&
    stored.modified === file.lastModified
  ) {
    return stored;
  }

  const mono = await decode_mono(file);
  const id = next_id++;
  const result = await new Promise<TrackAnalysis>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    get_worker().postMessage(
      { id, mono, sample_rate: ANALYSIS_SAMPLE_RATE },
      [mono.buffer]
    );
  });
  await dbPut('analysis', {
    ...result,
    track_id,
    version: ANALYSIS_VERSION,
    size: file.size,
    modified: file.lastModified
  } satisfies StoredAnalysis).catch((error) => console.error('Could not save the BPM', error));
  return result;
}
