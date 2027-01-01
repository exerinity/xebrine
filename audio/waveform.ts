import { dbGet, dbPut } from '../management/db';
import { decode_mono } from './track_analysis';

const WAVEFORM_VERSION = 2;
const WAVEFORM_POINTS = 400;

interface StoredWaveform {
  track_id: string;
  version: number;
  size: number;
  modified: number;
  levels: Float32Array;
}

function measure_levels(mono: Float32Array): Float32Array {
  const levels = new Float32Array(WAVEFORM_POINTS);
  for (let point = 0; point < WAVEFORM_POINTS; point++) {
    const start = Math.floor((point * mono.length) / WAVEFORM_POINTS);
    const end = Math.floor(((point + 1) * mono.length) / WAVEFORM_POINTS);
    let sum = 0;
    for (let index = start; index < end; index++) sum += mono[index] * mono[index];
    levels[point] = Math.sqrt(sum / Math.max(1, end - start));
  }
  return levels;
}

export function waveform_decibels(levels: Float32Array, fraction: number): string {
  const level = levels[Math.min(levels.length - 1, Math.floor(fraction * levels.length))];
  return level > 0 ? `${Math.round(20 * Math.log10(level))} dB` : '-inf dB';
}

export async function load_waveform(track_id: string, file: File): Promise<Float32Array | null> {
  const stored = await dbGet<StoredWaveform>('waveforms', track_id).catch(() => undefined);
  return stored?.version === WAVEFORM_VERSION &&
    stored.size === file.size &&
    stored.modified === file.lastModified
    ? stored.levels
    : null;
}

export async function build_waveform(track_id: string, file: File): Promise<Float32Array> {
  const levels = measure_levels(await decode_mono(file));
  await dbPut('waveforms', {
    track_id,
    version: WAVEFORM_VERSION,
    size: file.size,
    modified: file.lastModified,
    levels
  } satisfies StoredWaveform).catch((error) => console.error('Could not save the waveform', error));
  return levels;
}
