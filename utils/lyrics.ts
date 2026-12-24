import type { LyricLine, Lyrics } from '../types';

export const INSTRUMENTAL_LYRICS_NOTICE = 'This song is an instrumental';

export function isInstrumentalLyrics(lyrics: Lyrics | null): boolean {
  return (
    lyrics?.instrumental === true ||
    (lyrics?.source === 'lrclib' &&
      lyrics.lines.length === 1 &&
      lyrics.lines[0]?.time === null &&
      lyrics.lines[0]?.text === INSTRUMENTAL_LYRICS_NOTICE)
  );
}

function sortLines(lines: LyricLine[]): LyricLine[] {
  return lines.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
}

export function parseLrc(text: string): LyricLine[] {
  const lines: LyricLine[] = [];
  let offsetMs = 0;
  for (const raw of text.split(/\r?\n/)) {
    const offsetMatch = raw.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]/i);
    if (offsetMatch) {
      offsetMs = parseInt(offsetMatch[1], 10);
      continue;
    }
    const timeRe = /\[(\d+):(\d{1,2}(?:\.\d{1,3})?)\]/g;
    const times: number[] = [];
    let m: RegExpExecArray | null;
    let lastIndex = 0;
    while ((m = timeRe.exec(raw))) {
      times.push(parseInt(m[1], 10) * 60 + parseFloat(m[2]));
      lastIndex = timeRe.lastIndex;
    }
    if (times.length === 0) continue;
    const content = raw
      .slice(lastIndex)
      .replace(/<\d+:\d+(?:\.\d+)?>/g, '')
      .trim();
    for (const t of times) {
      lines.push({ time: Math.max(0, t - offsetMs / 1000), text: content });
    }
  }
  return sortLines(lines);
}

export function parseSrt(text: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const blocks = text.replace(/^﻿/, '').split(/\r?\n\s*\r?\n/);
  for (const block of blocks) {
    const rows = block.split(/\r?\n/).filter((r) => r.trim().length > 0);
    const timeIdx = rows.findIndex((r) => r.includes('-->'));
    if (timeIdx === -1) continue;
    const m = rows[timeIdx].match(/(\d+):(\d{2}):(\d{2})[,.](\d{1,3})/);
    if (!m) continue;
    const time = +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000;
    const content = rows
      .slice(timeIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (content) lines.push({ time, text: content });
  }
  return sortLines(lines);
}

export function parseVtt(text: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const body = text.replace(/^﻿/, '');
  const blocks = body.split(/\r?\n\s*\r?\n/);
  for (const block of blocks) {
    const rows = block.split(/\r?\n/).filter((r) => r.trim().length > 0);
    if (rows.length === 0) continue;
    const first = rows[0].trim();
    if (/^(WEBVTT|NOTE|STYLE|REGION)/.test(first)) continue;
    const timeIdx = rows.findIndex((r) => r.includes('-->'));
    if (timeIdx === -1) continue;
    const m = rows[timeIdx].match(/(?:(\d+):)?(\d{1,2}):(\d{2})\.(\d{3})/);
    if (!m) continue;
    const time = (m[1] ? +m[1] * 3600 : 0) + +m[2] * 60 + +m[3] + +m[4] / 1000;
    const content = rows
      .slice(timeIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (content) lines.push({ time, text: content });
  }
  return sortLines(lines);
}

function decodeXml(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function xmlAttr(source: string, name: string): string | null {
  const match = source.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
  return match ? decodeXml(match[1] ?? match[2] ?? '') : null;
}

export function parseTtmlTime(value: string | null): number | null {
  if (!value) return null;
  const raw = value.trim();
  const metric = raw.match(/^(\d+(?:\.\d+)?)(ms|s|m|h)$/i);
  if (metric) {
    const amount = parseFloat(metric[1]);
    const unit = metric[2].toLowerCase();
    if (unit === 'ms') return amount / 1000;
    if (unit === 's') return amount;
    if (unit === 'm') return amount * 60;
    return amount * 3600;
  }
  const parts = raw.split(':');
  if (parts.length < 1 || parts.length > 3 || parts.some((part) => !/^\d+(?:\.\d+)?$/.test(part))) return null;
  const numbers = parts.map(Number);
  if (numbers.some((part) => !Number.isFinite(part))) return null;
  if (numbers.length === 3) return numbers[0] * 3600 + numbers[1] * 60 + numbers[2];
  if (numbers.length === 2) return numbers[0] * 60 + numbers[1];
  return numbers[0];
}

function lineFromTtmlParagraph(attrText: string, inner: string): LyricLine | null {
  const words: LyricLine['words'] = [];
  const spanRe = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
  let last = 0;
  for (const match of inner.matchAll(spanRe)) {
    const gap = inner.slice(last, match.index).replace(/<[^>]+>/g, '');
    const body = match[2].replace(/<[^>]+>/g, '');
    const text = decodeXml(gap + body);
    const time = parseTtmlTime(xmlAttr(match[1], 'begin'));
    if (text) {
      words.push({
        time: time ?? 0,
        end: parseTtmlTime(xmlAttr(match[1], 'end')),
        text
      });
    }
    last = (match.index ?? 0) + match[0].length;
  }
  const tail = decodeXml(inner.slice(last).replace(/<[^>]+>/g, ''));
  if (tail && words.length > 0) words[words.length - 1].text += tail;

  if (words.length > 0) {
    words[0].text = words[0].text.replace(/^\s+/, '');
    const lastWord = words[words.length - 1];
    lastWord.text = lastWord.text.replace(/\s+$/, '');
  }
  const kept = words.filter((word) => word.text.length > 0);
  const text = (kept.length > 0 ? kept.map((word) => word.text).join('') : decodeXml(inner.replace(/<[^>]+>/g, ''))).trim();
  if (!text) return null;
  const time = parseTtmlTime(xmlAttr(attrText, 'begin')) ?? kept[0]?.time ?? null;
  return { time, text, words: kept.length > 0 ? kept : undefined };
}

export function parseTtml(xml: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const match of xml.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const line = lineFromTtmlParagraph(match[1], match[2]);
    if (line) lines.push(line);
  }
  return sortLines(lines);
}

export function toLrc(lines: LyricLine[]): string {
  return lines
    .filter((l) => l.time !== null)
    .map((l) => {
      const t = l.time as number;
      const m = Math.floor(t / 60);
      const s = (t % 60).toFixed(2).padStart(5, '0');
      return `[${String(m).padStart(2, '0')}:${s}]${l.text}`;
    })
    .join('\n');
}

type LyricFormat = 'lrc' | 'srt' | 'vtt' | 'plain';

function detectFormat(fileName: string, text: string): LyricFormat {
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (ext === 'lrc' || ext === 'srt' || ext === 'vtt') return ext;
  if (/^﻿?WEBVTT/.test(text)) return 'vtt';
  if (text.includes('-->')) return 'srt';
  if (/\[\d+:\d{1,2}(?:\.\d{1,3})?\]/.test(text)) return 'lrc';
  return 'plain';
}

export function parseLyricsFile(fileName: string, text: string): Lyrics | null {
  const format = detectFormat(fileName, text);
  let lines: LyricLine[];
  switch (format) {
    case 'lrc':
      lines = parseLrc(text);
      break;
    case 'srt':
      lines = parseSrt(text);
      break;
    case 'vtt':
      lines = parseVtt(text);
      break;
    case 'plain':
      lines = text
        .split(/\r?\n/)
        .map((t) => ({ time: null, text: t.trim() }))
        .filter((l) => l.text.length > 0);
      break;
  }
  if (lines.length === 0) return null;
  const synced = lines.every((l) => l.time !== null);
  return { synced, source: 'file', lines };
}

export function lyricsIsWordSync(lyrics: Lyrics): boolean {
  return lyrics.lines.some((line) => line.words && line.words.length > 0);
}
