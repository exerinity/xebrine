import { useEffect, useState } from 'react';
import { useAlbumArt } from '../hooks/album_art';
import type { QueueItem } from '../types';
import { CoverPlaceholder } from './cover_placeholder';
import { ScrollingText } from './scrolling_text';

interface TrackPreviewCardProps {
  item: QueueItem;
  onPlay(): void;
  title?: string;
}

interface TrackPreviewSlotProps {
  item: QueueItem | null;
  empty_text: string;
  onPlay(): void;
  title?: string;
}

export function TrackPreviewSlot({ item, empty_text, onPlay, title }: TrackPreviewSlotProps) {
  const [displayed_item, set_displayed_item] = useState(item);
  const [phase, set_phase] = useState<'visible' | 'leaving' | 'entering'>('visible');

  useEffect(() => {
    if (displayed_item?.key !== item?.key) {
      set_phase('leaving');
      return;
    }
    set_displayed_item(item);
    set_phase((current) => (current === 'leaving' ? 'visible' : current));
  }, [displayed_item, item]);

  return (
    <div
      key={displayed_item?.key ?? 'empty'}
      className={phase === 'visible' ? undefined : `xe_side-panel__up-next-card--${phase}`}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget) return;
        if (phase === 'leaving') {
          set_displayed_item(item);
          set_phase('entering');
        } else if (phase === 'entering') {
          set_phase('visible');
        }
      }}
    >
      {displayed_item ? (
        <TrackPreviewCard item={displayed_item} onPlay={onPlay} title={title} />
      ) : (
        <p className="xe_empty-note">{empty_text}</p>
      )}
    </div>
  );
}

export function TrackPreviewCard({ item, onPlay, title }: TrackPreviewCardProps) {
  const artUrl = useAlbumArt(item.track.id, item.track);

  return (
    <button
      type="button"
      className="xe_fullscreen-player__track-card"
      onClick={onPlay}
      title={title}
    >
      <span className="xe_fullscreen-player__track-art">
        {artUrl ? <img src={artUrl} alt="" /> : <CoverPlaceholder loading={artUrl === undefined} size={18} />}
      </span>
      <span className="xe_fullscreen-player__track-copy">
        <ScrollingText text={item.track.title} className="xe_fullscreen-player__track-title" />
        <ScrollingText text={item.track.artist} className="xe_fullscreen-player__track-artist" />
      </span>
    </button>
  );
}
