export function playback_duration(audio_duration: number, track_duration: number): number {
  const from_audio = Number.isFinite(audio_duration) && audio_duration > 0 ? audio_duration : 0;
  const from_meta = Number.isFinite(track_duration) && track_duration > 0 ? track_duration : 0;
  return Math.max(from_audio, from_meta);
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function formatDurationShort(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.floor(seconds);
  const parts: string[] = [];
  const units: [number, string][] = [
    [86400, 'd'],
    [3600, 'h'],
    [60, 'm'],
    [1, 's']
  ];
  let rem = total;
  for (const [size, label] of units) {
    const value = Math.floor(rem / size);
    rem -= value * size;
    if (value > 0) parts.push(`${value}${label}`);
  }
  return parts.length ? parts.join(' ') : '0s';
}

export function format_elapsed(ms: number): string {
  if (ms < 1000) return `${Math.max(1, Math.floor(ms))}ms`;
  if (ms < 60000) return `${Math.floor(ms / 100) / 10}s`;
  return formatDurationShort(ms / 1000);
}

export interface DurationPart {
  value: number;
  unit: string;
}

const BREAKDOWN_UNITS: [number, string][] = [
  [365 * 86400, 'year'],
  [30 * 86400, 'month'],
  [7 * 86400, 'week'],
  [86400, 'day'],
  [3600, 'hour'],
  [60, 'minute'],
  [1, 'second']
];

export function durationBreakdown(seconds: number): DurationPart[] {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  let rem = Math.floor(seconds);
  const parts: DurationPart[] = [];
  for (const [size, unit] of BREAKDOWN_UNITS) {
    const value = Math.floor(rem / size);
    rem -= value * size;
    if (value > 0) parts.push({ value, unit });
  }
  return parts;
}

export function formatBytes(bytes: number): string {
  const GB = 1024 * 1024 * 1024;
  const MB = 1024 * 1024;
  if (bytes >= GB) {
    const gb = bytes / GB;
    return `${gb >= 10 ? gb.toFixed(1) : gb.toFixed(2)} GB`;
  }
  return `${Math.round(bytes / MB)} MB`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseSeekInput(raw: string, duration: number): number | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.endsWith('%')) {
    const pct = Number(s.slice(0, -1).trim());
    if (!Number.isFinite(pct)) return null;
    return clamp((pct / 100) * duration, 0, duration);
  }
  if (s.includes(':')) {
    const parts = s.split(':');
    if (parts.some((p) => !/^\d+(\.\d+)?$/.test(p.trim()))) return null;
    const secs = parts.reduce((acc, p) => acc * 60 + Number(p.trim()), 0);
    return clamp(secs, 0, duration);
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return clamp(n, 0, duration);
}

export type VolumeBoostTier = 0 | 1 | 2 | 3 | 4 | 5;

export function volumeBoostTier(volume: number): VolumeBoostTier {
  if (volume <= 1) return 0;
  const percent = volume * 100;
  if (percent <= 110) return 1;
  if (percent <= 117) return 2;
  if (percent <= 127) return 3;
  if (percent <= 139) return 4;
  return 5;
}