const TOKEN_BEFORE = '(?<![\\p{L}\\p{N}_])';
const TOKEN_AFTER = '(?![\\p{L}\\p{N}_])';
const STEM_SUFFIX = '(?:ing|ed|es|s|er|ers|y|ty)?';

/** @typedef {'exact' | 'stem'} ProfanityMode */

/** @type {{ word: string, mode: ProfanityMode }[]} */
export const PROFANITY_ENTRIES = [
  { word: 'motherfucker', mode: 'stem' },
  { word: 'asshole', mode: 'exact' },
  { word: 'bastard', mode: 'stem' },
  { word: 'faggot', mode: 'stem' },
  { word: 'nigger', mode: 'stem' },
  { word: 'nigga', mode: 'stem' },
  { word: 'bitch', mode: 'stem' },
  { word: 'whore', mode: 'stem' },
  { word: 'pussy', mode: 'exact' },
  { word: 'slut', mode: 'stem' },
  { word: 'fuck', mode: 'stem' },
  { word: 'shit', mode: 'stem' },
  { word: 'cock', mode: 'exact' },
  { word: 'dick', mode: 'exact' },
  { word: 'cunt', mode: 'exact' }
];

export const PROFANITY_WORDS = PROFANITY_ENTRIES.map((entry) => entry.word);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patternForEntry({ word, mode }) {
  const esc = escapeRegex(word);
  const body = mode === 'stem' ? `${esc}${STEM_SUFFIX}` : esc;
  return `${TOKEN_BEFORE}${body}${TOKEN_AFTER}`;
}

const PROFANITY_REGEX = new RegExp(
  [...PROFANITY_ENTRIES]
    .sort((a, b) => b.word.length - a.word.length)
    .map(patternForEntry)
    .join('|'),
  'giu'
);

/** @param {string} text */
export function matchProfanity(text) {
  if (!text) return [];
  const matches = [];
  for (const match of text.matchAll(PROFANITY_REGEX)) {
    const index = match.index;
    if (index === undefined) continue;
    matches.push({ index, text: match[0] });
  }
  return matches;
}

/** @param {string} text */
export function containsProfanity(text) {
  return matchProfanity(text).length > 0;
}