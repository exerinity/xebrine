import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLibrary } from './context/library_context';
import { usePlayer } from './src/context/player';
import { intelligentShuffle } from './queue/shuffle';
import { getRecentIds } from './queue/history';
import { usePageTitle } from './hooks/page_title';
import type { TrackMeta } from './types';

export const INTENT_PATHS = {
  shuffleall: '/intent/shuffleall',
  playall: '/intent/playall'
} as const;

export type IntentName = keyof typeof INTENT_PATHS;

const INTENT_NAMES = new Set<string>(Object.keys(INTENT_PATHS));

export function isIntentName(value: string): value is IntentName {
  return INTENT_NAMES.has(value);
}

function runIntent(
  intent: IntentName,
  tracks: TrackMeta[],
  playNow: ReturnType<typeof usePlayer>['playNow']
) {
  if (tracks.length === 0) return;
  if (intent === 'playall') {
    playNow(tracks, 0);
    return;
  }
  const order = intelligentShuffle(tracks, (t) => ({ id: t.id, artist: t.artist }), getRecentIds());
  playNow(order, 0);
}

export function IntentPage() {
  const { intent: rawIntent } = useParams();
  const intent = rawIntent?.toLowerCase() ?? '';
  const navigate = useNavigate();
  const { tracks } = useLibrary();
  const { playNow, remoteLocked } = usePlayer();
  const handled = useRef(false);

  usePageTitle('Opening Xebrine');

  useEffect(() => {
    if (handled.current) return;
    if (!isIntentName(intent)) {
      handled.current = true;
      navigate('/', { replace: true });
      return;
    }
    if (remoteLocked) {
      handled.current = true;
      navigate('/', { replace: true });
      return;
    }
    if (tracks.length === 0) return;
    handled.current = true;
    runIntent(intent, tracks, playNow);
    navigate('/', { replace: true });
  }, [intent, tracks, playNow, remoteLocked, navigate]);

  return null;
}