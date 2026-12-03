import { parse as parseYaml } from 'yaml';
import type { LyricLine, Lyrics } from '../types';
import { INSTRUMENTAL_LYRICS_NOTICE } from './lyrics';

interface LyricsfileWord {
  text?: string;
  start_ms?: number;
  end_ms?: number;
}

interface LyricsfileLine {
  text?: string;
  start_ms?: number;
  end_ms?: number;
  words?: LyricsfileWord[];
}

interface LyricsfileDocument {
  metadata?: {
    instrumental?: boolean;
    offset_ms?: number;
  };
  lines?: LyricsfileLine[];
  plain?: string;
}

function msToSeconds(ms: number, offsetMs: number): number {
  return Math.max(0, (ms - offsetMs) / 1000);
}

function lineFromLyricsfile(entry: LyricsfileLine, offsetMs: number): LyricLine | null {
  const text = typeof entry.text === 'string' ? entry.text : '';
  if (!text.trim() && (!entry.words || entry.words.length === 0)) return null;
  if (typeof entry.start_ms !== 'number' || !Number.isFinite(entry.start_ms)) {
    if (text.trim()) return { time: null, text: text.trim() };
    return null;
  }

  const words = (entry.words ?? [])
    .filter((word) => typeof word.text === 'string' && word.text.length > 0)
    .map((word) => ({
      time:
        typeof word.start_ms === 'number' && Number.isFinite(word.start_ms)
          ? msToSeconds(word.start_ms, offsetMs)
          : 0,
      end:
        typeof word.end_ms === 'number' && Number.isFinite(word.end_ms)
          ? msToSeconds(word.end_ms, offsetMs)
          : null,
      text: word.text as string
    }));

  const line: LyricLine = {
    time: msToSeconds(entry.start_ms, offsetMs),
    text: text.trim() || words.map((word) => word.text).join('')
  };
  if (words.length > 0) line.words = words;
  return line;
}

export function parseLrclibLyricsfile(text: string, instrumentalFlag = false): Lyrics | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  let document: LyricsfileDocument;
  try {
    const parsed = parseYaml(trimmed);
    if (!parsed || typeof parsed !== 'object') return null;
    document = parsed as LyricsfileDocument;
  } catch {
    return null;
  }

  const instrumental = Boolean(document.metadata?.instrumental) || instrumentalFlag;
  const offsetMs =
    typeof document.metadata?.offset_ms === 'number' && Number.isFinite(document.metadata.offset_ms)
      ? document.metadata.offset_ms
      : 0;

  const lines = (document.lines ?? [])
    .map((entry) => lineFromLyricsfile(entry, offsetMs))
    .filter((line): line is LyricLine => line !== null);

  if (lines.length > 0) {
    const synced = lines.every((line) => line.time !== null);
    return { synced, source: 'lrclib', instrumental, lines };
  }

  const plain = typeof document.plain === 'string' ? document.plain.trim() : '';
  if (plain) {
    const plainLines = plain.split(/\r?\n/).map((row) => ({ time: null, text: row.trim() }));
    return { synced: false, source: 'lrclib', instrumental, lines: plainLines };
  }

  if (instrumental) {
    return {
      synced: false,
      source: 'lrclib',
      instrumental: true,
      lines: [{ time: null, text: INSTRUMENTAL_LYRICS_NOTICE }]
    };
  }

  return null;
}