import { dbDelete, dbPut } from './db';
import type { Lyrics, StoredLyrics } from '../types';
import { clearExplicit } from '../utils/explicit_tracks';

export type LyricsLookup = Pick<Lyrics, 'source' | 'match'> & { tryOther?: boolean; avoidWbw?: boolean };

interface LyricsChange {
  trackId: string;
  lyrics: Lyrics | null;
}

const lyrics_not_found = new Set<string>();

function lyrics_lookup_key(trackId: string, lookup: LyricsLookup): string {
  return `${trackId}\0${lookup.source}\0${lookup.match ?? 'strict'}\0${lookup.tryOther ? '1' : '0'}\0${lookup.avoidWbw ? '1' : '0'}`;
}

export function markLyricsNotFound(trackId: string, lookup: LyricsLookup): void {
  if (lookup.source === 'file') return;
  lyrics_not_found.add(lyrics_lookup_key(trackId, lookup));
}

export function isLyricsNotFound(trackId: string, lookup: LyricsLookup): boolean {
  if (lookup.source === 'file') return false;
  return lyrics_not_found.has(lyrics_lookup_key(trackId, lookup));
}

export function clearLyricsNotFound(trackId: string): void {
  const prefix = `${trackId}\0`;
  for (const key of lyrics_not_found) {
    if (key.startsWith(prefix)) lyrics_not_found.delete(key);
  }
}

const listeners = new Set<(change: LyricsChange) => void>();

export function subscribeLyricsChanges(listener: (change: LyricsChange) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(change: LyricsChange): void {
  for (const listener of listeners) listener(change);
}

export async function saveLyrics(trackId: string, lyrics: Lyrics): Promise<void> {
  clearLyricsNotFound(trackId);
  clearExplicit(trackId);
  const stored = { trackId, lyrics } satisfies StoredLyrics;
  await dbPut('lyrics', stored);
  notify(stored);
}

export async function deleteLyrics(trackId: string): Promise<void> {
  clearLyricsNotFound(trackId);
  clearExplicit(trackId);
  await dbDelete('lyrics', trackId);
  notify({ trackId, lyrics: null });
}
