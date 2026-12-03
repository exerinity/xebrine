import type { Lyrics, TrackMeta } from '../types';
import { INSTRUMENTAL_LYRICS_NOTICE, lyricsIsWordSync, parseLrc } from '../utils/lyrics';
import { parseLrclibLyricsfile } from '../utils/lrclib_lyricsfile';
import { is_online, online_signal } from '../utils/online_status';

const BASE = 'https://lrclib.net/api';
const APP_ID = 'UYWODolpZMBzTh0yDKdr17o3jEw1njlUzecBGif1M3w';
const CLIENT_HEADER = 'Xebrine v10.0 (https://xebrine.com)';
const REQUEST_GAP_MS = 300;
const DEFAULT_RETRY_AFTER_MS = 30_000;
export { INSTRUMENTAL_LYRICS_NOTICE };

let requestQueue: Promise<void> = Promise.resolve();
let lastRequestCompletedAt: number | null = null;
let rateLimitedUntil = 0;

export type LrclibMode = 'strict' | 'lax';

export function lrclibSummaryUsable(summary: LrclibSearchSummary): boolean {
  return summary.hasSyncedLyrics || summary.hasPlainLyrics || summary.instrumental;
}

export interface LrclibSearchSummary {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  hasWordSync: boolean;
  hasPlainLyrics: boolean;
  hasSyncedLyrics: boolean;
  hasLyricsfile: boolean;
}

export interface LrclibRecord {
  id: number;
  name: string;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  hasWordSync?: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
  lyricsfile: string;
}

export interface LrclibSearchParams {
  q?: string;
  trackName?: string;
  artistName?: string;
  albumName?: string;
}

export interface LrclibSignature {
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
}

export class LrclibError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | undefined;
  readonly code: number | undefined;
  readonly apiName: string | undefined;

  constructor(
    status: number,
    message: string,
    retryAfterMs?: number,
    code?: number,
    apiName?: string
  ) {
    super(message);
    this.name = 'LrclibError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.code = code;
    this.apiName = apiName;
  }
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted', 'AbortError');
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  if (ms <= 0) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(abortReason(signal as AbortSignal));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function rejectOnAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortReason(signal));

  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortReason(signal));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      }
    );
  });
}

function enqueueRequest<T>(request: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const turn = requestQueue.then(async () => {
    const nextAfterGap = lastRequestCompletedAt === null ? 0 : lastRequestCompletedAt + REQUEST_GAP_MS;
    const earliestStart = Math.max(nextAfterGap, rateLimitedUntil);
    await wait(earliestStart - Date.now(), signal);
    if (signal?.aborted) throw abortReason(signal);
    if (!is_online()) throw new Error('You are offline');

    try {
      return await request();
    } finally {
      lastRequestCompletedAt = Date.now();
    }
  });

  requestQueue = turn.then(
    () => undefined,
    () => undefined
  );
  return rejectOnAbort(turn, signal);
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Math.ceil(Number(trimmed) * 1000);

  const date = Date.parse(trimmed);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

async function toLrclibError(response: Response): Promise<LrclibError> {
  let code: number | undefined;
  let apiName: string | undefined;
  let message = `LRCLIB responded with ${response.status}`;

  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object') {
      const error = body as Record<string, unknown>;
      if (typeof error.code === 'number') code = error.code;
      if (typeof error.name === 'string') apiName = error.name;
      if (typeof error.message === 'string' && error.message.trim()) message = error.message;
    }
  } catch {
    null;
  }

  const retryAfterMs =
    response.status === 429
      ? (parseRetryAfter(response.headers.get('Retry-After')) ?? DEFAULT_RETRY_AFTER_MS)
      : undefined;
  if (retryAfterMs !== undefined) {
    rateLimitedUntil = Math.max(rateLimitedUntil, Date.now() + retryAfterMs);
  }
  return new LrclibError(response.status, message, retryAfterMs, code, apiName);
}

async function requestJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  if (!is_online()) throw new Error('You are offline');
  const active_signal = online_signal(signal);
  return enqueueRequest(async () => {
    const response = await fetch(`${BASE}${path}`, {
      signal: active_signal,
      headers: {
        Accept: 'application/json',
        'Lrclib-App-Id': APP_ID,
        'Lrclib-Client': CLIENT_HEADER
      }
    });
    if (!response.ok) throw await toLrclibError(response);
    return response.json() as Promise<T>;
  }, active_signal);
}

function addTrimmed(params: URLSearchParams, name: string, value: string | undefined): void {
  const trimmed = value?.trim();
  if (trimmed) params.set(name, trimmed);
}

function searchParams(search: LrclibSearchParams): URLSearchParams {
  const params = new URLSearchParams();
  const keyword = search.q?.trim();
  if (keyword) {
    params.set('q', keyword);
  } else {
    const trackName = search.trackName?.trim();
    if (!trackName) throw new TypeError('LRCLIB search requires q or trackName');
    params.set('track_name', trackName);
    addTrimmed(params, 'artist_name', search.artistName);
    addTrimmed(params, 'album_name', search.albumName);
  }
  return params;
}

export async function searchLyricsRecords(
  search: LrclibSearchParams,
  signal?: AbortSignal
): Promise<LrclibRecord[]> {
  return requestJson<LrclibRecord[]>(`/search?${searchParams(search)}`, signal);
}

export async function searchLyricsSummaries(
  search: LrclibSearchParams,
  signal?: AbortSignal
): Promise<LrclibSearchSummary[]> {
  return requestJson<LrclibSearchSummary[]>(`/v2/search?${searchParams(search)}`, signal);
}

export async function getLyricsBySignature(
  signature: LrclibSignature,
  signal?: AbortSignal
): Promise<LrclibRecord | null> {
  const trackName = signature.trackName.trim();
  const artistName = signature.artistName.trim();
  if (!trackName || !artistName) {
    throw new TypeError('LRCLIB signature lookup requires trackName and artistName');
  }

  const params = new URLSearchParams({ track_name: trackName, artist_name: artistName });
  addTrimmed(params, 'album_name', signature.albumName);
  if (
    typeof signature.duration === 'number' &&
    Number.isFinite(signature.duration) &&
    signature.duration >= 1 &&
    signature.duration <= 3600
  ) {
    params.set('duration', String(signature.duration));
  }

  try {
    return await requestJson<LrclibRecord>(`/get?${params}`, signal);
  } catch (error) {
    if (error instanceof LrclibError && error.status === 404) return null;
    throw error;
  }
}

export async function getLyricsById(id: number, signal?: AbortSignal): Promise<LrclibRecord | null> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new RangeError('LRCLIB ID must be a positive integer');
  try {
    return await requestJson<LrclibRecord>(`/get/${id}`, signal);
  } catch (error) {
    if (error instanceof LrclibError && error.status === 404) return null;
    throw error;
  }
}

export function lyricsFromLrclibRecord(
  record: LrclibRecord,
  options?: { avoidWbw?: boolean }
): Lyrics | null {
  const avoidWbw = options?.avoidWbw === true;

  const fromSyncedLyrics = (): Lyrics | null => {
    if (!record.syncedLyrics) return null;
    const lines = parseLrc(record.syncedLyrics);
    if (lines.length === 0) return null;
    return { synced: true, source: 'lrclib', instrumental: record.instrumental, lines };
  };

  const fromLyricsfile = (): Lyrics | null => {
    if (!record.lyricsfile?.trim()) return null;
    const parsed = parseLrclibLyricsfile(record.lyricsfile, record.instrumental);
    if (!parsed) return null;
    if (avoidWbw && lyricsIsWordSync(parsed)) return null;
    return parsed;
  };

  if (avoidWbw) {
    const synced = fromSyncedLyrics();
    if (synced) return synced;
    const file = fromLyricsfile();
    if (file) return file;
  } else {
    const file = fromLyricsfile();
    if (file) return file;
    const synced = fromSyncedLyrics();
    if (synced) return synced;
  }
  if (record.plainLyrics) {
    const lines = record.plainLyrics.split(/\r?\n/).map((text) => ({ time: null, text: text.trim() }));
    return {
      synced: false,
      source: 'lrclib',
      instrumental: record.instrumental,
      lines
    };
  }
  if (record.instrumental) {
    return {
      synced: false,
      source: 'lrclib',
      instrumental: true,
      lines: [{ time: null, text: INSTRUMENTAL_LYRICS_NOTICE }]
    };
  }
  return null;
}

export async function fetchLyrics(
  track: TrackMeta,
  mode: LrclibMode,
  signal?: AbortSignal,
  avoidWbw?: boolean
): Promise<Lyrics | null> {
  let record: LrclibRecord | null;
  if (mode === 'strict') {
    record = await getLyricsBySignature(
      {
        artistName: track.artist,
        trackName: track.title,
        albumName: track.album,
        duration: Math.round(track.duration)
      },
      signal
    );
  } else {
    const results = await searchLyricsSummaries(
      { artistName: track.artist, trackName: track.title },
      signal
    );
    const score = (candidate: LrclibSearchSummary): number => {
      let value = candidate.hasSyncedLyrics ? 4 : candidate.hasPlainLyrics ? 1 : 0;
      if (candidate.hasWordSync) value += avoidWbw ? -2 : 1;
      if (avoidWbw && candidate.hasSyncedLyrics && !candidate.hasWordSync) value += 1;
      if (track.duration > 0 && candidate.duration > 0) {
        value += 2 / (1 + Math.abs(candidate.duration - track.duration));
      }
      return value;
    };
    const pick =
      results
        .filter((candidate) => {
          if (!(candidate.hasSyncedLyrics || candidate.hasPlainLyrics || candidate.instrumental)) {
            return false;
          }
          if (
            avoidWbw &&
            candidate.hasWordSync &&
            !candidate.hasSyncedLyrics &&
            !candidate.hasPlainLyrics &&
            !candidate.instrumental
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => score(b) - score(a))[0] ?? null;
    record = pick ? await getLyricsById(pick.id, signal) : null;
  }

  if (!record) return null;
  return lyricsFromLrclibRecord(record, { avoidWbw });
}
