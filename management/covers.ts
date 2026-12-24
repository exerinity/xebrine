import { dbClear, dbGet, dbPut } from './db';
import { readCoverArt } from './metadata';
import { optimizeCoverImage, THUMB_COVER_EDGE } from '../utils/cover_image';
import type { TrackMeta } from '../types';

interface StoredCover {
  key: string;
  blob: Blob;
  optimized?: true;
}

const memCache = new Map<string, Promise<string | null>>();
let clearPromise: Promise<void> | null = null;

export function clearCoverCache(): Promise<void> {
  if (clearPromise) return clearPromise;
  const pending = [...memCache.values()];
  memCache.clear();
  clearPromise = Promise.allSettled(pending)
    .then(() => dbClear('covers'))
    .finally(() => {
      clearPromise = null;
    });
  return clearPromise;
}

const MAX_CONCURRENT = 4;
let active = 0;
const waiters: (() => void)[] = [];

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiters.push(resolve));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiters.shift()?.();
  }
}
export function getAlbumArt(
  key: string,
  sample: TrackMeta,
  getFile: (track: TrackMeta) => Promise<File>,
  thumb = false
): Promise<string | null> {
  if (clearPromise) return clearPromise.then(() => getAlbumArt(key, sample, getFile, thumb));
  const cache_key = thumb ? `thumb:${key}` : key;
  let promise = memCache.get(cache_key);
  if (!promise) {
    promise = withSlot(async () => {
      try {
        const art = await (thumb ? load_thumb(cache_key, key, sample, getFile) : load(key, sample, getFile));
        return art ? URL.createObjectURL(art) : null;
      } catch {
        memCache.delete(cache_key);
        return null;
      }
    });
    memCache.set(cache_key, promise);
  }
  return promise;
}

async function load_thumb(
  thumb_key: string,
  key: string,
  sample: TrackMeta,
  getFile: (track: TrackMeta) => Promise<File>
): Promise<Blob | null> {
  const stored = await dbGet<StoredCover>('covers', thumb_key);
  if (stored) return stored.blob;
  const art = await load(key, sample, getFile);
  if (!art) return null;
  const thumb = await optimizeCoverImage(art, THUMB_COVER_EDGE);
  await dbPut('covers', { key: thumb_key, blob: thumb, optimized: true } satisfies StoredCover);
  return thumb;
}

async function load(
  key: string,
  sample: TrackMeta,
  getFile: (track: TrackMeta) => Promise<File>
): Promise<Blob | null> {
  const stored = await dbGet<StoredCover>('covers', key);
  if (stored) {
    if (stored.blob.size === 0) return null;
    if (stored.optimized) return stored.blob;
    const art = await optimizeCoverImage(stored.blob).catch(() => null);
    await dbPut('covers', { key, blob: art ?? new Blob([]), optimized: true } satisfies StoredCover);
    return art;
  }
  const file = await getFile(sample);
  const art = await readCoverArt(file);
  await dbPut('covers', { key, blob: art ?? new Blob([]), optimized: true } satisfies StoredCover);
  return art;
}
