import { dbClear, dbGet, dbPut } from './db';
import { readCoverArt } from './metadata';
import { optimizeCoverImage } from '../utils/cover_image';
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
  getFile: (track: TrackMeta) => Promise<File>
): Promise<string | null> {
  if (clearPromise) return clearPromise.then(() => getAlbumArt(key, sample, getFile));
  let promise = memCache.get(key);
  if (!promise) {
    promise = withSlot(() => load(key, sample, getFile));
    memCache.set(key, promise);
  }
  return promise;
}

async function load(
  key: string,
  sample: TrackMeta,
  getFile: (track: TrackMeta) => Promise<File>
): Promise<string | null> {
  try {
    const stored = await dbGet<StoredCover>('covers', key);
    if (stored) {
      if (stored.blob.size === 0) return null;
      if (stored.optimized) return URL.createObjectURL(stored.blob);
      const art = await optimizeCoverImage(stored.blob).catch(() => null);
      await dbPut('covers', { key, blob: art ?? new Blob([]), optimized: true } satisfies StoredCover);
      return art ? URL.createObjectURL(art) : null;
    }
    const file = await getFile(sample);
    const art = await readCoverArt(file);
    await dbPut('covers', { key, blob: art ?? new Blob([]), optimized: true } satisfies StoredCover);
    return art ? URL.createObjectURL(art) : null;
  } catch {
    memCache.delete(key);
    return null;
  }
}
