import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLibrary } from '../context/library_context';
import { groupArtists, type ArtistGroup } from '../utils/groups';
import { useArtistMenu } from '../hooks/artist_menu';
import { toSlugParam } from '../utils/slug';
import { SortSelect, type SortDirection, type SortOption } from '../components/sort_select';
import { ContextMenu } from '../components/context_menu';
import { ScanStatusBanner } from '../components/scan_status_banner';
import { useInfiniteScroll } from '../hooks/infinite_scroll';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';
import { SearchIcon } from '../components/icons';

type ArtistSort = 'name' | 'albums' | 'tracks';

const SORT_OPTIONS: SortOption<ArtistSort>[] = [
  { value: 'name', label: 'Name' },
  { value: 'albums', label: 'Albums' },
  { value: 'tracks', label: 'Tracks' }
];

const SORT_KEY = 'xebrine.artistsSort';

function loadSort(): { sort: ArtistSort; direction: SortDirection } {
  const raw = localStorage.getItem(SORT_KEY);
  if (raw === 'name-desc') {
    try {
      localStorage.setItem(SORT_KEY, 'name');
      localStorage.setItem(`${SORT_KEY}.direction`, 'desc');
    } catch {
      null;
    }
    return { sort: 'name', direction: 'desc' };
  }
  return {
    sort: SORT_OPTIONS.some((o) => o.value === raw) ? (raw as ArtistSort) : 'name',
    direction:
      localStorage.getItem(`${SORT_KEY}.direction`) === 'desc' || raw === 'tracks' ? 'desc' : 'asc'
  };
}

export function ArtistsPage() {
  const { tracks } = useLibrary();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [{ sort, direction }, setSortState] = useState(loadSort);
  const [menu, setMenu] = useState<{ x: number; y: number; artist: ArtistGroup } | null>(null);
  const { buildMenu } = useArtistMenu();
  usePageTitle('Artists');

  const changeSort = (value: ArtistSort) => {
    setSortState((current) => ({ ...current, sort: value }));
    try {
      localStorage.setItem(SORT_KEY, value);
    } catch {
      null;
    }
  };

  const changeDirection = (value: SortDirection) => {
    setSortState((current) => ({ ...current, direction: value }));
    try {
      localStorage.setItem(`${SORT_KEY}.direction`, value);
    } catch {
      null;
    }
  };

  const artists = useMemo(() => groupArtists(tracks), [tracks]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? artists.filter((a) => a.name.toLowerCase().includes(q)) : artists;
    const copy = [...filtered];
    const factor = direction === 'asc' ? 1 : -1;
    switch (sort) {
      case 'name':
        copy.sort((a, b) => factor * a.name.localeCompare(b.name));
        break;
      case 'albums':
        copy.sort((a, b) => factor * (a.albumCount - b.albumCount || a.name.localeCompare(b.name)));
        break;
      case 'tracks':
        copy.sort((a, b) => factor * (a.tracks.length - b.tracks.length || a.name.localeCompare(b.name)));
        break;
    }
    return copy;
  }, [artists, query, sort, direction]);

  const { visible: paged, hasMore, sentinelRef } = useInfiniteScroll(visible);

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <h1 className="xe_page__title">Artists</h1>
        <div className="xe_search-field">
          <SearchIcon size={14} />
          <input
            className="xe_search-input"
            type="search"
            placeholder="Search artists..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <SortSelect
          value={sort}
          onChange={changeSort}
          options={SORT_OPTIONS}
          direction={direction}
          onDirectionChange={changeDirection}
        />
        <span className="xe_page__meta">{artists.length} artists</span>
      </div>
      <ScanStatusBanner />
      {visible.length === 0 ? (
        <p className="xe_empty-note">
          {tracks.length === 0 ? 'Your library is empty!' : 'No artists match...'}
        </p>
      ) : (
        <div className="xe_page__scroll">
          {paged.map((a) => (
            <button
              key={a.name}
              type="button"
              className="xe_artist-row"
              onClick={() => navigate(`/artists/${toSlugParam(a.name)}`)}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ x: e.clientX, y: e.clientY, artist: a });
              }}
            >
              <span className="xe_artist-row__name">{a.name}</span>
              <span className="xe_artist-row__meta">
                {a.albumCount} album{a.albumCount === 1 ? '' : 's'} / {a.tracks.length} track
                {a.tracks.length === 1 ? '' : 's'}
              </span>
            </button>
          ))}
          {hasMore && <div ref={sentinelRef} className="xe_infinite-sentinel" aria-hidden="true" />}
        </div>
      )}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={buildMenu(menu.artist)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
