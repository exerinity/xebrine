import { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../context/player';
import { QueueList } from '../components/queue_list';
import { formatTime } from '../utils/format';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';
import { NoteIcon, RefreshIcon, SearchIcon, TrashIcon } from '../components/icons';

const ACTION_CONFIRM_MS = 2000;
type ConfirmAction = 'jumble' | 'clear-others' | 'clear-queue';

export function QueuePage() {
  const { queue, current, jumbleQueue, clearQueue, clearOthers } = usePlayer();
  const totalSeconds = queue.reduce((sum, item) => sum + item.track.duration, 0);
  const [query, setQuery] = useState('');
  const [show_current_request, set_show_current_request] = useState(0);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const confirmTimer = useRef<number | null>(null);
  usePageTitle('Queue');

  useEffect(() => {
    return () => {
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
    };
  }, []);

  const requestConfirmation = (action: ConfirmAction) => {
    if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
    if (confirmAction === action) {
      confirmTimer.current = null;
      setConfirmAction(null);
      if (action === 'jumble') jumbleQueue();
      if (action === 'clear-others') clearOthers();
      if (action === 'clear-queue') clearQueue();
      return;
    }
    setConfirmAction(action);
    confirmTimer.current = window.setTimeout(() => {
      confirmTimer.current = null;
      setConfirmAction(null);
    }, ACTION_CONFIRM_MS);
  };

  const show_current = () => {
    setQuery('');
    set_show_current_request((request) => request + 1);
  };

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <h1 className="xe_page__title">Queue</h1>
        <span className="xe_page__meta">
          {queue.length} track{queue.length === 1 ? '' : 's'} ({formatTime(totalSeconds)} total)
        </span>
        <div className="xe_search-field">
          <SearchIcon size={14} />
          <input
            className="xe_search-input"
            type="search"
            placeholder="Search queue..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="xe_btn"
          onClick={show_current}
          disabled={!current}
          title={current ? 'Scroll to the current song' : 'Nothing is playing'}
        >
          <NoteIcon size={14} />
          Show current
        </button>
        <button
          type="button"
          className={`xe_btn xe_btn--quiet${confirmAction === 'jumble' ? ' xe_btn--armed' : ''}`}
          onClick={() => requestConfirmation('jumble')}
          disabled={queue.length < 2}
          title="Randomise the entire queue order"
        >
          <RefreshIcon size={14} />
          {confirmAction === 'jumble' ? 'Really?' : 'Jumble queue'}
        </button>
        <button
          type="button"
          className={`xe_btn xe_btn--quiet${confirmAction === 'clear-others' ? ' xe_btn--armed' : ''}`}
          onClick={() => requestConfirmation('clear-others')}
          disabled={!current || queue.length <= 1}
        >
          <TrashIcon size={14} />
          {confirmAction === 'clear-others' ? 'Really?' : 'Clear others'}
        </button>
        <button
          type="button"
          className={`xe_btn xe_btn--quiet${confirmAction === 'clear-queue' ? ' xe_btn--armed' : ''}`}
          onClick={() => requestConfirmation('clear-queue')}
          disabled={queue.length === 0}
        >
          <TrashIcon size={14} />
          {confirmAction === 'clear-queue' ? 'Really?' : 'Clear queue'}
        </button>
      </div>
      <div className="xe_page__scroll">
        <QueueList query={query} show_current_request={show_current_request} />
      </div>
    </div>
  );
}
