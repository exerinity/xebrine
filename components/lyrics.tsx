import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlayer } from '../src/context/player';
import { useSettings, type LyricsSource } from '../context/settings_context';
import {
  fetchLyrics,
  INSTRUMENTAL_LYRICS_NOTICE,
  LrclibError,
  lyricsFromLrclibRecord,
  type LrclibRecord
} from '../api/lrclib';
import { fetchUnisonLyrics, UNISON_SITE, UnisonError } from '../api/unison';
import { lyricsIsWordSync, parseLyricsFile, toLrc } from '../utils/lyrics';
import { dbGet } from '../management/db';
import {
  deleteLyrics,
  isLyricsNotFound,
  markLyricsNotFound,
  saveLyrics,
  subscribeLyricsChanges
} from '../management/stored_lyrics';
import { containsProfanity } from '../utils/profanity';
import { clearExplicit, markExplicit } from '../utils/explicit_tracks';
import { search_menu_item } from '../utils/search_menu';
import { toast } from '../utils/toast';
import type { LrclibMode } from '../api/lrclib';
import type { LyricLine, Lyrics, StoredLyrics, TrackMeta } from '../types';
import { Spinner } from './spinner';
import { Modal } from './modal';
import { LrclibSearchModal } from './lrclib_search_modal';
import { ContextMenu, type ContextMenuItem } from './context_menu';
import {
  DownloadIcon,
  NoteIcon,
  SearchIcon,
  ShareIcon,
  TrashIcon,
  UnisonLogoIcon,
  UploadIcon
} from './icons';
import { is_online, use_online } from '../hooks/online_status';

type Status = 'idle' | 'waiting' | 'loading' | 'notfound' | 'error' | 'offline' | 'ratelimited' | 'badfile';
type RetryStatus = { seconds: number; attempt: number };
const AUTO_SEARCH_DELAY_MS = 2222;
const LYRICS_FALLBACK_DELAY_MS = 2000;
const REQUEST_RETRY_DELAY_MS = 3000;
const MAX_REQUEST_RETRIES = 5;
const NUDGE_SECONDS = 5;
const LONG_HOLD_SECONDS = 20;
const HEADING_MAX = 25;
const ACCEPTED_LYRICS_FILE = /\.(lrc|srt|vtt)$/i;

const STATUS_TEXT: Record<Exclude<Status, 'idle' | 'loading' | 'ratelimited'>, string> = {
  waiting: 'One moment...',
  notfound: 'No lyrics found',
  error: 'All attempts exhausted, please try again',
  offline: 'Connect to the internet',
  badfile: 'Could not read any lyrics from that file'
};

function providerStatusText(status: 'loading' | 'ratelimited', source: 'lrclib' | 'unison'): string {
  const name = source === 'unison' ? 'Unison' : 'LRCLIB';
  if (status === 'loading') return `Searching ${name}...`;
  return `${name} is rate limiting you - slow down!`;
}

function lyricsSourceLabel(source: Lyrics['source']): string {
  if (source === 'lrclib') return 'LRCLIB';
  if (source === 'unison') return 'Unison';
  return 'Imported';
}

function lyricsTimingLabel(lyrics: Lyrics): string {
  if (lyricsIsWordSync(lyrics)) return 'wbw';
  return lyrics.synced ? 'synced' : 'unsynced';
}

function activeWordIndex(line: LyricLine | undefined, time: number): number {
  const words = line?.words;
  if (!words || words.length === 0) return -1;
  let index = -1;
  for (let i = 0; i < words.length; i++) {
    if (words[i].time <= time) index = i;
    else break;
  }
  return index;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function providerStatus(error: unknown): number | undefined {
  if (error instanceof LrclibError || error instanceof UnisonError) return error.status;
  return undefined;
}

function isRateLimited(error: unknown): boolean {
  return providerStatus(error) === 429;
}

function isRetryableRequestError(error: unknown): boolean {
  const status = providerStatus(error);
  if (status === undefined) return true;
  return status === 408 || status === 503 || status >= 500;
}

function retryStatusText({ seconds, attempt }: RetryStatus): string {
  return `Request failed, retrying in ${seconds}... (${attempt}/${MAX_REQUEST_RETRIES} attempts)`;
}

function alternateLyricsSource(source: LyricsSource): LyricsSource {
  return source === 'unison' ? 'lrclib' : 'unison';
}

async function fetchProviderLyrics(
  source: LyricsSource,
  target: TrackMeta,
  mode: LrclibMode,
  signal: AbortSignal,
  avoidWbw: boolean
): Promise<Lyrics | null> {
  const found =
    source === 'unison'
      ? await fetchUnisonLyrics(target, mode, signal, avoidWbw)
      : await fetchLyrics(target, mode, signal, avoidWbw);
  return found ? { ...found, match: mode } : null;
}

function storedLyricsMatch(
  stored: StoredLyrics,
  primary: LyricsSource,
  mode: LrclibMode,
  tryOther: boolean,
  avoidWbw: boolean
): boolean {
  if (stored.lyrics.source === 'file') return true;
  if (stored.lyrics.match !== mode) return false;
  if (avoidWbw && lyricsIsWordSync(stored.lyrics)) return false;
  if (stored.lyrics.source === primary) return true;
  return tryOther && stored.lyrics.source === alternateLyricsSource(primary);
}

function isInstrumentalLyrics(lyrics: Lyrics | null): boolean {
  return (
    lyrics?.instrumental === true ||
    (lyrics?.source === 'lrclib' &&
      lyrics.lines.length === 1 &&
      lyrics.lines[0]?.time === null &&
      lyrics.lines[0]?.text === INSTRUMENTAL_LYRICS_NOTICE)
  );
}

function waitMs(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timeout);
      reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function waitForRequestRetry(signal: AbortSignal, onCountdown: (seconds: number) => void): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
  }

  return new Promise((resolve, reject) => {
    const retryAt = Date.now() + REQUEST_RETRY_DELAY_MS;
    let lastSeconds = -1;
    let timeout = 0;
    let countdown = 0;
    const cleanup = () => {
      window.clearTimeout(timeout);
      window.clearInterval(countdown);
      signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
    };
    const updateCountdown = () => {
      const seconds = Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
      if (seconds === lastSeconds) return;
      lastSeconds = seconds;
      onCountdown(seconds);
    };

    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) {
      onAbort();
      return;
    }
    updateCountdown();
    countdown = window.setInterval(updateCountdown, 100);
    timeout = window.setTimeout(() => {
      cleanup();
      resolve();
    }, REQUEST_RETRY_DELAY_MS);
  });
}

function lineHeading(text: string): string {
  const trimmed = text.trim() || '♪';
  return trimmed.length > HEADING_MAX ? `${trimmed.slice(0, HEADING_MAX)}...` : trimmed;
}

function lyric_line_span(lines: Lyrics['lines'], index: number, track_end: number): number {
  const start = lines[index].time;
  if (start === null) return 0;
  for (let j = index + 1; j < lines.length; j++) {
    const next = lines[j].time;
    if (next !== null) return Math.max(0, next - start);
  }
  return Number.isFinite(track_end) && track_end > start ? track_end - start : 0;
}

function LyricWords({ line, active, wordIndex }: { line: LyricLine; active: boolean; wordIndex: number }) {
  if (!line.words || line.words.length === 0) return <>{line.text || '♪'}</>;
  return (
    <>
      {line.words.map((word, index) => (
        <span
          key={index}
          className={
            active
              ? `xe_lyrics-word${index < wordIndex ? ' xe_lyrics-word--sung' : index === wordIndex ? ' xe_lyrics-word--current' : ''}`
              : 'xe_lyrics-word'
          }
        >
          {word.text}
        </span>
      ))}
    </>
  );
}

function LyricsHoldDots({ fill }: { fill: number }) {
  const clamped = Math.min(1, Math.max(0, fill));
  return (
    <span className="xe_lyrics-hold" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{ '--hold': Math.min(1, Math.max(0, clamped * 3 - i)) } as CSSProperties}
        />
      ))}
    </span>
  );
}

function editableLyricsText(lyrics: Lyrics | null): string {
  if (!lyrics) return '';
  return lyrics.synced ? toLrc(lyrics.lines) : lyrics.lines.map((line) => line.text).join('\n');
}

const LRCLIB_SITE = 'https://lrclib.net';
const LRCLIB_ICON = '/i/xebrine/icon/lrclib.png';

function LyricsSourceFooter({ lyrics }: { lyrics: Lyrics }) {
  if (lyrics.source === 'file') return null;
  if (lyrics.source === 'lrclib') {
    return (
      <p className="xe_lyrics-panel__source">
        <span className="xe_lyrics-panel__source-mark">
          <img src={LRCLIB_ICON} width={14} height={14} alt="" />
        </span>
        <span>
          Lyrics courtesy of{' '}
          <a href={LRCLIB_SITE} target="_blank" rel="noopener noreferrer">
            LRCLIB
          </a>
        </span>
      </p>
    );
  }
  const videoId = lyrics.unison?.videoId;
  const submitter = lyrics.unison?.submitter;
  const unisonUrl = videoId
    ? `${UNISON_SITE}/song/${encodeURIComponent(videoId)}`
    : UNISON_SITE;
  const curatorUrl =
    submitter?.keyId?.trim()
      ? `${UNISON_SITE}/curator/${encodeURIComponent(submitter.keyId.trim())}`
      : null;
  const submitterName = submitter?.displayName?.trim();
  return (
    <p className="xe_lyrics-panel__source">
      <span className="xe_lyrics-panel__source-mark">
        <UnisonLogoIcon size={14} />
      </span>
      <span>
        {submitterName && curatorUrl ? (
          <>
            Lyrics by{' '}
            <a href={curatorUrl} target="_blank" rel="noopener noreferrer">
              {submitterName}
            </a>{' '}
            from{' '}
            <a href={unisonUrl} target="_blank" rel="noopener noreferrer">
              Unison
            </a>
          </>
        ) : (
          <>
            Lyrics from{' '}
            <a href={unisonUrl} target="_blank" rel="noopener noreferrer">
              Unison
            </a>
            {submitterName ? ` · submitted by ${submitterName}` : null}
          </>
        )}
      </span>
    </p>
  );
}

interface LyricsPanelProps {
  showToolbar?: boolean;
  variant?: 'page' | 'fullscreen' | 'sidebar';
  droppedFile?: File | null;
  onDroppedFileHandled?(): void;
  onHideLyricsChange?(hide_lyrics: boolean): void;
}

export function LyricsPanel({
  showToolbar = true,
  variant = 'page',
  droppedFile = null,
  onDroppedFileHandled,
  onHideLyricsChange
}: LyricsPanelProps) {
  const { current, seek, audioRef, duration } = usePlayer();
  const { settings } = useSettings();
  const online = use_online();
  const navigate = useNavigate();
  const track = current?.track ?? null;

  const [lyricsResult, setLyricsResult] = useState<StoredLyrics | null>(null);
  const lyrics = lyricsResult && lyricsResult.trackId === track?.id ? lyricsResult.lyrics : null;
  const line_spans = useMemo(
    () => (lyrics ? lyrics.lines.map((_, i) => lyric_line_span(lyrics.lines, i, duration)) : []),
    [lyrics, duration]
  );
  const instrumental = isInstrumentalLyrics(lyrics);
  const [status, setStatus] = useState<Status>('idle');
  const hide_lyrics =
    instrumental || status === 'notfound' || status === 'error' || status === 'offline' || status === 'ratelimited';
  const [retryStatus, setRetryStatus] = useState<RetryStatus | null>(null);
  const [searchingSource, setSearchingSource] = useState<LyricsSource>('lrclib');
  const [loadHint, setLoadHint] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [activeWord, setActiveWord] = useState(-1);
  const [wait_fill, set_wait_fill] = useState<number | null>(null);
  const [following, setFollowing] = useState(true);
  const [lrclibSearchOpen, setLrclibSearchOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; index: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLElement | null)[]>([]);
  const userScrollUntil = useRef(0);
  const followTimerRef = useRef(0);
  const requestAbortRef = useRef<AbortController | null>(null);
  const menuOpenRef = useRef(false);
  const trackIdRef = useRef(track?.id);

  menuOpenRef.current = menu !== null;
  trackIdRef.current = track?.id;

  useEffect(() => {
    onHideLyricsChange?.(hide_lyrics);
  }, [hide_lyrics, onHideLyricsChange]);

  useEffect(() => () => window.clearTimeout(followTimerRef.current), []);

  const runSearch = useCallback(
    async (target: TrackMeta, signal: AbortSignal) => {
      const isCurrentRequest = () => !signal.aborted && requestAbortRef.current?.signal === signal;
      if (!isCurrentRequest()) return;
      setRetryStatus(null);
      setLoadHint(null);
      if (!is_online()) {
        setStatus('offline');
        return;
      }
      setSearchingSource(settings.lyricsSource);
      setStatus('loading');
      try {
        let found: Lyrics | null = null;
        let retries = 0;
        while (true) {
          try {
            found = await fetchProviderLyrics(
              settings.lyricsSource,
              target,
              settings.lyricsMode,
              signal,
              settings.lyricsAvoidWbw
            );
            if (!found && settings.lyricsTryOtherOnNotFound) {
              const other = alternateLyricsSource(settings.lyricsSource);
              if (isCurrentRequest()) {
                setLoadHint(`Not found, retrying with ${lyricsSourceLabel(other)}...`);
              }
              await waitMs(LYRICS_FALLBACK_DELAY_MS, signal);
              if (!isCurrentRequest()) return;
              setLoadHint(null);
              setSearchingSource(other);
              found = await fetchProviderLyrics(
                other,
                target,
                settings.lyricsMode,
                signal,
                settings.lyricsAvoidWbw
              );
            }
            break;
          } catch (error) {
            const rateLimited = isRateLimited(error);
            if (
              signal.aborted ||
              isAbortError(error) ||
              rateLimited ||
              !isRetryableRequestError(error) ||
              !is_online() ||
              retries >= MAX_REQUEST_RETRIES
            ) {
              throw error;
            }
            retries += 1;
            await waitForRequestRetry(signal, (seconds) => {
              if (isCurrentRequest()) setRetryStatus({ seconds, attempt: retries });
            });
            if (isCurrentRequest()) setRetryStatus(null);
            if (!is_online()) throw error;
          }
        }
        if (!isCurrentRequest()) return;
        setLoadHint(null);
        if (found) {
          setLyricsResult({ trackId: target.id, lyrics: found });
          setStatus('idle');
          await saveLyrics(target.id, found);
        } else {
          markLyricsNotFound(target.id, {
            source: settings.lyricsSource,
            match: settings.lyricsMode,
            tryOther: settings.lyricsTryOtherOnNotFound,
            avoidWbw: settings.lyricsAvoidWbw
          });
          setLyricsResult(null);
          setStatus('notfound');
        }
      } catch (error) {
        if (!isCurrentRequest()) return;
        setRetryStatus(null);
        setLoadHint(null);
        if (isAbortError(error)) return;
        setLyricsResult(null);
        setStatus(isRateLimited(error) ? 'ratelimited' : !is_online() ? 'offline' : 'error');
      }
    },
    [settings.lyricsSource, settings.lyricsMode, settings.lyricsTryOtherOnNotFound, settings.lyricsAvoidWbw]
  );

  useEffect(() => {
    requestAbortRef.current?.abort();
    setLyricsResult(null);
    setStatus('idle');
    setRetryStatus(null);
    setLoadHint(null);
    setActiveIndex(-1);
    setActiveWord(-1);
    setLrclibSearchOpen(false);
    setMenu(null);
    if (!track) return;
    let cancelled = false;
    let timer = 0;
    const controller = new AbortController();
    requestAbortRef.current = controller;

    (async () => {
      const stored = await dbGet<StoredLyrics>('lyrics', track.id);
      if (cancelled || controller.signal.aborted) return;
      const storedMatches =
        stored &&
        storedLyricsMatch(
          stored,
          settings.lyricsSource,
          settings.lyricsMode,
          settings.lyricsTryOtherOnNotFound,
          settings.lyricsAvoidWbw
        );
      if (stored && storedMatches) {
        setLyricsResult(stored);
      } else if (
        isLyricsNotFound(track.id, {
          source: settings.lyricsSource,
          match: settings.lyricsMode,
          tryOther: settings.lyricsTryOtherOnNotFound,
          avoidWbw: settings.lyricsAvoidWbw
        })
      ) {
        setStatus('notfound');
      } else {
        if (!is_online()) {
          setStatus('offline');
          return;
        }
        setStatus('waiting');
        timer = window.setTimeout(() => {
          if (!cancelled && !controller.signal.aborted) void runSearch(track, controller.signal);
        }, AUTO_SEARCH_DELAY_MS);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    track?.id,
    runSearch,
    settings.lyricsSource,
    settings.lyricsMode,
    settings.lyricsTryOtherOnNotFound,
    settings.lyricsAvoidWbw
  ]);

  useEffect(() => {
    if (online || !track || lyrics || (status !== 'waiting' && status !== 'loading')) return;
    setRetryStatus(null);
    setStatus('offline');
  }, [online, track?.id, lyrics, status]);

  useEffect(() => {
    if (!online || status !== 'offline' || !track || !requestAbortRef.current) return;
    void runSearch(track, requestAbortRef.current.signal);
  }, [online, status, track?.id, runSearch]);

  useEffect(() => {
    return subscribeLyricsChanges(({ trackId, lyrics: changedLyrics }) => {
      if (trackIdRef.current !== trackId) return;
      requestAbortRef.current?.abort();
      requestAbortRef.current = null;
      setLyricsResult(changedLyrics ? { trackId, lyrics: changedLyrics } : null);
      setStatus('idle');
      setRetryStatus(null);
    });
  }, []);

  useEffect(() => {
    if (!track || !lyrics || !settings.tagExplicitSongs) return;
    const text = lyrics.lines.map((line) => line.text).join(' ');
    if (containsProfanity(text)) markExplicit(track.id);
    else clearExplicit(track.id);
  }, [track, lyrics, settings.tagExplicitSongs]);

  useEffect(() => {
    if (!lyrics?.synced) {
      setActiveIndex(-1);
      setActiveWord(-1);
      set_wait_fill(null);
      return;
    }
    const lines = lyrics.lines;
    let raf = 0;
    const tick = () => {
      const t = (audioRef.current?.currentTime ?? 0) + 0.05;
      let idx = -1;
      for (let i = 0; i < lines.length; i++) {
        if ((lines[i].time as number) <= t) idx = i;
        else break;
      }
      setActiveIndex((prev) => (prev === idx ? prev : idx));
      const wordIndex = activeWordIndex(idx >= 0 ? lines[idx] : undefined, t);
      setActiveWord((prev) => (prev === wordIndex ? prev : wordIndex));
      const line = idx >= 0 ? lines[idx] : null;
      let fill: number | null = null;
      if (line && !line.text.trim() && line.time !== null) {
        const audio_end = audioRef.current?.duration;
        const track_end = Number.isFinite(audio_end) && (audio_end as number) > 0 ? (audio_end as number) : duration;
        const span = lyric_line_span(lines, idx, track_end);
        if (span > LONG_HOLD_SECONDS) {
          fill = Math.min(1, Math.max(0, (t - line.time) / span));
        }
      }
      const rounded = fill === null ? null : Math.round(fill * 300) / 300;
      set_wait_fill((prev) => (prev === rounded ? prev : rounded));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lyrics, audioRef, duration]);

  useEffect(() => {
    if (activeIndex < 0 || menuOpenRef.current || Date.now() < userScrollUntil.current) return;
    const container = containerRef.current;
    const line = lineRefs.current[activeIndex];
    if (!container || !line) return;
    container.scrollTo({
      top: line.offsetTop - container.clientHeight / 2 + line.offsetHeight / 2,
      behavior: 'smooth'
    });
  }, [activeIndex]);

  const markUserScroll = () => {
    userScrollUntil.current = Date.now() + 4000;
    if (variant !== 'fullscreen') return;
    setFollowing(false);
    window.clearTimeout(followTimerRef.current);
    followTimerRef.current = window.setTimeout(() => setFollowing(true), 4000);
  };

  const preferUserLyrics = useCallback(() => {
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    setStatus('idle');
    setRetryStatus(null);
  }, []);

  const applyLrclibRecord = async (record: LrclibRecord) => {
    if (!track) return;
    const targetId = track.id;
    const parsed = lyricsFromLrclibRecord(record, { avoidWbw: settings.lyricsAvoidWbw });
    if (!parsed) throw new Error('That LRCLIB entry has no usable synced or plain lyrics');
    const found = { ...parsed, match: settings.lyricsMode };
    preferUserLyrics();
    await saveLyrics(targetId, found);
    if (trackIdRef.current !== targetId) return;
    setLyricsResult({ trackId: targetId, lyrics: found });
    setStatus('idle');
    setLrclibSearchOpen(false);
  };

  const importFile = useCallback(async (file: File) => {
    if (!ACCEPTED_LYRICS_FILE.test(file.name)) {
      toast.error("That's not an accepted lyrics file type");
      return;
    }
    if (!track) return;
    preferUserLyrics();
    const parsed = parseLyricsFile(file.name, await file.text());
    if (!parsed) {
      setStatus('badfile');
      return;
    }
    setLyricsResult({ trackId: track.id, lyrics: parsed });
    setStatus('idle');
    await saveLyrics(track.id, parsed);
  }, [track, preferUserLyrics]);

  useEffect(() => {
    if (!droppedFile) return;
    void importFile(droppedFile).finally(onDroppedFileHandled);
  }, [droppedFile, importFile, onDroppedFileHandled]);

  const applyPaste = async () => {
    if (!track) return;
    preferUserLyrics();
    const parsed = parseLyricsFile('', pasteText);
    if (!parsed) {
      setStatus('badfile');
      return;
    }
    setLyricsResult({ trackId: track.id, lyrics: parsed });
    setStatus('idle');
    await saveLyrics(track.id, parsed);
    setPasteOpen(false);
    setPasteText('');
  };

  const exportLrc = () => {
    if (!lyrics || !track) return;
    const blob = new Blob([toLrc(lyrics.lines)], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${track.artist} - ${track.title}.lrc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const menuItems = (index: number): ContextMenuItem[] => {
    const line = lyrics?.lines[index];
    if (!line) return [];
    const items: ContextMenuItem[] = [];
    if (line.time !== null) {
      const time = line.time;
      items.push(
        {
          label: 'Jump to this line',
          onSelect: () => seek(time),
          submenu: [
            {
              heading: 'Jump...',
              label: `...${NUDGE_SECONDS} seconds before`,
              onSelect: () => seek(time - NUDGE_SECONDS)
            },
            {
              label: `...${NUDGE_SECONDS} seconds after`,
              onSelect: () => seek(time + NUDGE_SECONDS)
            }
          ]
        }
      );
    }
    if (line.text.trim()) {
      items.push(
        {
          label: 'Copy this line',
          separatorBefore: items.length > 0,
          onSelect: () =>
            navigator.clipboard
              .writeText(line.text)
              .then(() => toast.success('Copied the line', 800))
              .catch(() => toast.error("Couldn't copy the line"))
        },
        search_menu_item(line.text, settings.searchEngine, settings.customSearchUrl)
      );
    }
    if (items[0]) items[0].heading = '"' + lineHeading(line.text) + '"';
    return items;
  };

  const removeLyrics = async () => {
    if (!track) return;
    preferUserLyrics();
    await deleteLyrics(track.id);
  };

  if (!track) {
    return <p className="xe_empty-note">When a song begins playing, the lyrics will be queried - and shown, if any - here.</p>;
  }

  return (
    <div
      className={`xe_lyrics-panel xe_lyrics-panel--${variant}`}
      data-instrumental={variant === 'fullscreen' && instrumental ? '' : undefined}
      data-lyrics-color={settings.lyricsColor}
    >
      {showToolbar && (
        <div className="xe_lyrics-panel__toolbar">
          <button
            type="button"
            className="xe_btn"
            onClick={() => {
              preferUserLyrics();
              setLrclibSearchOpen(true);
            }}
          >
            <SearchIcon size={14} />
            Search LRCLIB
          </button>
          <button type="button" className="xe_btn" onClick={() => fileInputRef.current?.click()}>
            <UploadIcon size={14} />
            Import LRC/SRT/VTT
          </button>
          <button
            type="button"
            className="xe_btn"
            onClick={() => {
              setPasteText(editableLyricsText(lyrics));
              setPasteOpen(true);
            }}
          >
            <NoteIcon size={14} />
            Paste LRC/SRT/VTT
          </button>
          {lyrics && lyrics.synced && (
            <button type="button" className="xe_btn" onClick={exportLrc}>
              <DownloadIcon size={14} />
              Download as LRC
            </button>
          )}
          {lyrics && (
            <button type="button" className="xe_btn" onClick={() => navigate('/lyrics/share')}>
              <ShareIcon size={14} />
              Share as image
            </button>
          )}
          {lyrics && (
            <button type="button" className="xe_btn xe_btn--quiet" onClick={removeLyrics}>
              <TrashIcon size={14} />
              Remove
            </button>
          )}
          {lyrics && (
            <span className="xe_lyrics-panel__badge">
              {lyricsSourceLabel(lyrics.source)} / {lyricsTimingLabel(lyrics)}
            </span>
          )}
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept=".lrc,.srt,.vtt"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void importFile(file);
          e.target.value = '';
        }}
      />

      {lrclibSearchOpen && (
        <LrclibSearchModal
          track={track}
          onSelect={applyLrclibRecord}
          onClose={() => setLrclibSearchOpen(false)}
        />
      )}

      {pasteOpen && (
        <Modal
          title="Paste lyrics"
          onClose={() => {
            setPasteOpen(false);
            setPasteText('');
          }}
        >
          <div className="xe_paste-form">
            <textarea
              className="xe_paste-form__input"
              autoFocus
              placeholder="Paste LRC, SRT, or VTT lyrics here..."
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
            <div className="xe_paste-form__actions">
              <button
                type="button"
                className="xe_btn xe_btn--quiet"
                onClick={() => {
                  setPasteOpen(false);
                  setPasteText('');
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="xe_btn xe_btn--accent"
                onClick={applyPaste}
                disabled={pasteText.trim() === ''}
              >
                Apply
              </button>
            </div>
          </div>
        </Modal>
      )}

      {status === 'waiting' || status === 'loading' ? (
        <>
          <p className="xe_lyrics-panel__status">
            <Spinner />
            {retryStatus
              ? retryStatusText(retryStatus)
              : loadHint
                ? loadHint
                : status === 'loading'
                  ? providerStatusText(status, searchingSource)
                  : STATUS_TEXT[status]}
          </p>
        </>
      ) : (
        status !== 'idle' && (
          <p className="xe_lyrics-panel__status">
            {status === 'ratelimited' ? providerStatusText(status, settings.lyricsSource) : STATUS_TEXT[status]}
          </p>
        )
      )}

      {lyrics && (
        <div
          className="xe_lyrics-panel__lines"
          ref={containerRef}
          data-context-menu-scroll-root
          data-following={variant === 'fullscreen' && lyrics.synced && following ? '' : undefined}
          onWheel={markUserScroll}
          onTouchMove={markUserScroll}
          onPointerDown={variant === 'fullscreen' ? markUserScroll : undefined}
        >
          {lyrics.lines.map((line, i) => {
            const clickable = line.time !== null;
            const long_hold = !line.text.trim() && line_spans[i] > LONG_HOLD_SECONDS;
            const hold_fill = long_hold ? (i < activeIndex ? 1 : i > activeIndex ? 0 : (wait_fill ?? 0)) : 0;
            return (
              <button
                key={i}
                type="button"
                ref={(el) => {
                  lineRefs.current[i] = el;
                }}
                className={`xe_lyrics-line${i === activeIndex ? ' xe_lyrics-line--active' : ''}${
                  clickable ? '' : ' xe_lyrics-line--static'
                }`}
                data-distance={variant === 'fullscreen' && activeIndex >= 0 ? Math.min(Math.abs(i - activeIndex), 3) : undefined}
                onClick={clickable ? () => seek(line.time as number) : undefined}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (!clickable && !line.text.trim()) return;
                  markUserScroll();
                  setMenu({ x: e.clientX, y: e.clientY, index: i });
                }}
                tabIndex={clickable ? 0 : -1}
              >
                {long_hold ? (
                  <LyricsHoldDots fill={hold_fill} />
                ) : (
                  <LyricWords line={line} active={i === activeIndex} wordIndex={activeWord} />
                )}
              </button>
            );
          })}
          <LyricsSourceFooter lyrics={lyrics} />
          <div className="xe_lyrics-panel__spacer" />
          {menu && (
            <ContextMenu
              x={menu.x}
              y={menu.y}
              items={menuItems(menu.index)}
              onClose={() => setMenu(null)}
              scrollRoot={containerRef}
            />
          )}
        </div>
      )}
    </div>
  );
}
