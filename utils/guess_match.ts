import type { TrackMeta } from '../types';
import { displayArtist } from './groups';
import { fuzzyThreshold, levenshtein } from './smart_search';

export type GuessField = 'title' | 'artist' | 'album';

const VERSION_WORDS =
  'radio|edit|mix|remix|version|remaster|remastered|live|acoustic|instrumental|demo|mono|stereo|single|ep|lp|album|original|extended|explicit|clean|deluxe|expanded|special|anniversary|edition|bonus|reissue|motion|picture|soundtrack|score';
const BRACKETS = /[([{][^)\]}]*[)\]}]/g;
const EXTRA_BRACKETS = new RegExp(
  `[([{][^)\\]}]*\\b(?:feat|ft|featuring|with|${VERSION_WORDS})\\b[^)\\]}]*[)\\]}]`,
  'gi'
);
const FEATURING = /\s(?:feat|ft|featuring)\b.*$/i;
const SUBTITLE = /\s[-\u2013\u2014]\s|:\s/;
const VERSION_ENDING = new RegExp(
  `(?:[\\s,]+(?:${VERSION_WORDS}|\\d{4}|(?:pt|part|vol|volume)\\b\\.?\\s*\\w+))+\\s*$`,
  'i'
);
const NAME_SEPARATORS = /[,;/&+()]|\b(?:and|x|vs|with|feat|ft|featuring)\b\.?/i;

const LETTERS = new Map([
  ['\u00e6', 'ae'],
  ['\u0153', 'oe'],
  ['\u00f8', 'o'],
  ['\u00df', 'ss'],
  ['\u0142', 'l']
]);
const SPOKEN = new Map([
  ['1', 'one'],
  ['2', 'two'],
  ['3', 'three'],
  ['4', 'four'],
  ['5', 'five'],
  ['6', 'six'],
  ['7', 'seven'],
  ['8', 'eight'],
  ['9', 'nine'],
  ['10', 'ten'],
  ['n', 'and'],
  ['no', 'number'],
  ['pt', 'part'],
  ['vol', 'volume']
]);

function normalize(text: string): string {
  const lower = text.toLowerCase().trim();
  const words = lower
    .replace(/^(?:the|a|an)\s+/, '')
    .replace(/&/g, ' and ')
    .replace(/[\u00e6\u0153\u00f8\u00df\u0142]/g, (letter) => LETTERS.get(letter) ?? letter)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .split(/[^\p{L}\p{N}]+/u);
  return words.map((word) => SPOKEN.get(word) ?? word).join('') || lower;
}

function song_key(text: string): string {
  return normalize(
    text.replace(BRACKETS, ' ').replace(FEATURING, '').split(SUBTITLE)[0].replace(VERSION_ENDING, '')
  );
}

function variants(text: string): string[] {
  const plain = text.replace(EXTRA_BRACKETS, ' ').replace(FEATURING, '');
  const forms = [text, plain, plain.replace(BRACKETS, ' ')].flatMap((form) => {
    const parts = form.split(SUBTITLE);
    return parts.map((_, index) => parts.slice(0, index + 1).join(' '));
  });
  return [...forms, ...forms.map((form) => form.replace(VERSION_ENDING, ''))].map(normalize).filter(Boolean);
}

function names(artist: string): string[] {
  return [artist, ...artist.split(NAME_SEPARATORS)];
}

function is_close(guess: string, answer: string): boolean {
  const length = Math.max(guess.length, answer.length);
  const edits = levenshtein(guess, answer);
  if (edits <= Math.max(fuzzyThreshold(length), Math.floor(length / 5))) return true;
  return length > 3 && edits === 2 && [...guess].sort().join('') === [...answer].sort().join('');
}

function accepted_answers(field: GuessField, track: TrackMeta, library: TrackMeta[]): string[] {
  if (field === 'title') return [track.title];
  if (field === 'artist') return [track.artist, displayArtist(track)].flatMap(names);
  const title = song_key(track.title);
  const artist = song_key(track.artist);
  const releases = library.filter((item) => song_key(item.title) === title && song_key(item.artist) === artist);
  return [track, ...releases].map((item) => item.album);
}

export function matches_guess(field: GuessField, guess: string, track: TrackMeta, library: TrackMeta[]): boolean {
  const guesses = (field === 'artist' ? names(guess) : [guess]).flatMap(variants);
  const answers = accepted_answers(field, track, library).flatMap(variants);
  return guesses.some((typed) => answers.some((answer) => is_close(typed, answer)));
}
