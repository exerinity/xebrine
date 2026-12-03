import type { LrclibMode } from './lrclib';
import type { Lyrics, TrackMeta } from '../types';
import { lyricsIsWordSync, parseLrc, parseTtml } from '../utils/lyrics';
import { is_online, online_signal } from '../utils/online_status';

export const UNISON_SITE = 'https://unison.betterlyrics.org';
const BASE = UNISON_SITE;
const DEFAULT_RETRY_AFTER_MS = 30_000;

export class UnisonError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | undefined;
  readonly code: string | undefined;

  constructor(status: number, message: string, retryAfterMs?: number, code?: string) {
    super(message);
    this.name = 'UnisonError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.code = code;
  }
}

interface UnisonSubmitter {
  keyId?: string;
  displayName?: string;
}

interface UnisonLyrics {
  id?: number;
  videoId?: string;
  song?: string;
  artist?: string;
  album?: string;
  format?: string;
  syncType?: string;
  lyrics?: string | null;
  submitter?: UnisonSubmitter | null;
}

interface UnisonEnvelope {
  success?: boolean;
  data?: UnisonLyrics;
  error?: string;
  code?: string;
  hint?: string;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Math.ceil(Number(trimmed) * 1000);
  const date = Date.parse(trimmed);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

async function readEnvelope(response: Response): Promise<UnisonLyrics | null> {
  let body: UnisonEnvelope | null = null;
  try {
    body = (await response.json()) as UnisonEnvelope;
  } catch {
    body = null;
  }
  if (response.status === 404 || body?.code === 'NOT_FOUND') return null;
  if (!response.ok || body?.success !== true || !body.data) {
    const retryAfterMs =
      response.status === 429 || response.status === 503
        ? (parseRetryAfter(response.headers.get('Retry-After')) ?? DEFAULT_RETRY_AFTER_MS)
        : undefined;
    const message = body?.error?.trim() || body?.hint?.trim() || `Unison responded with ${response.status}`;
    throw new UnisonError(response.status, message, retryAfterMs, body?.code);
  }
  return body.data;
}

function lyricsFromUnison(record: UnisonLyrics): Lyrics | null {
  const body = record.lyrics?.trim();
  if (!body) return null;
  const format = record.format?.toLowerCase();
  const lines =
    format === 'ttml' || body.startsWith('<tt')
      ? parseTtml(body)
      : format === 'lrc' || /\[\d+:\d{1,2}(?:\.\d{1,3})?\]/.test(body)
        ? parseLrc(body)
        : body
            .split(/\r?\n/)
            .map((text) => ({ time: null, text: text.trim() }))
            .filter((line) => line.text.length > 0);
  if (lines.length === 0) return null;
  const synced = lines.every((line) => line.time !== null);
  const videoId = record.videoId?.trim() || undefined;
  const keyId = record.submitter?.keyId?.trim() || undefined;
  const displayName = record.submitter?.displayName?.trim() || undefined;
  const submitter =
    keyId || displayName
      ? { ...(keyId ? { keyId } : {}), ...(displayName ? { displayName } : {}) }
      : undefined;
  return {
    synced,
    source: 'unison',
    lines,
    ...(videoId || submitter ? { unison: { ...(videoId ? { videoId } : {}), ...(submitter ? { submitter } : {}) } } : {})
  };
}

export async function fetchUnisonLyrics(
  track: TrackMeta,
  mode: LrclibMode,
  signal?: AbortSignal,
  avoidWbw?: boolean
): Promise<Lyrics | null> {
  const song = track.title.trim();
  const artist = track.artist.trim();
  if (!song || !artist) return null;
  if (!is_online()) throw new Error('You are offline');

  const params = new URLSearchParams({ song, artist });
  if (
    mode === 'strict' &&
    Number.isFinite(track.duration) &&
    track.duration >= 1 &&
    track.duration <= 3600
  ) {
    params.set('duration', String(Math.round(track.duration)));
  }

  const active = online_signal(signal);
  const response = await fetch(`${BASE}/lyrics?${params}`, {
    signal: active,
    headers: { Accept: 'application/json' }
  });
  const record = await readEnvelope(response);
  if (!record) return null;
  const lyrics = lyricsFromUnison(record);
  if (!lyrics) return null;
  if (avoidWbw && lyricsIsWordSync(lyrics)) return null;
  return lyrics;
}
