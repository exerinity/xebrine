import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLibrary } from '../context/library_context';
import { usePlayer } from '../context/player';
import { groupArtists, type ArtistGroup } from '../utils/groups';
import { intelligentShuffle } from '../queue/shuffle';
import { getRecentIds } from '../queue/history';
import { LibraryNote } from '../components/library_note';
import { PlaylistCover } from '../components/playlist_cover';
import { useArtistMenu } from '../hooks/artist_menu';
import { toSlugParam } from '../utils/slug';
import { SortSelect, type SortDirection, type SortOption } from '../components/sort_select';
import { ContextMenu } from '../components/context_menu';
import { ScanStatusBanner } from '../components/scan_status_banner';
import { useScrollRestoration } from '../hooks/scroll_restoration';
import { useInfiniteScroll } from '../hooks/infinite_scroll';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';
import { GridIcon, ListIcon, PersonIcon, PlayIcon, PlusIcon, SearchIcon, ShuffleIcon } from '../components/icons';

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

type ArtistsView = 'list' | 'grid';
const VIEW_KEY = 'xebrine.artistsView';

function load_view(): ArtistsView {
  return localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list';
}

function artist_meta(artist: ArtistGroup) {
  return `${artist.albumCount} album${artist.albumCount === 1 ? '' : 's'} / ${artist.tracks.length} track${artist.tracks.length === 1 ? '' : 's'}`;
}

interface ArtistCardProps {
  artist: ArtistGroup;
  on_open(): void;
  on_menu(x: number, y: number): void;
}

function ArtistCard({ artist, on_open, on_menu }: ArtistCardProps) {
  const { playNow, enqueueEnd, remoteLocked } = usePlayer();

  return (
    <div
      className="xe_album-card"
      onClick={on_open}
      onContextMenu={(event) => {
        event.preventDefault();
        on_menu(event.clientX, event.clientY);
      }}
    >
      <div className="xe_album-card__art">
        <PlaylistCover playlist_id={artist.name} tracks={artist.tracks} icon={PersonIcon} />
        <div className="xe_album-card__actions">
          <button
            type="button"
            className="xe_album-card__action"
            disabled={remoteLocked}
            title="Shuffle artist"
            onClick={(event) => {
              event.stopPropagation();
              playNow(
                intelligentShuffle(artist.tracks, (track) => ({ id: track.id, artist: track.artist }), getRecentIds()),
                0
              );
            }}
          >
            <ShuffleIcon size={14} />
          </button>
          <button
            type="button"
            className="xe_album-card__action"
            disabled={remoteLocked}
            title="Enqueue"
            onClick={(event) => {
              event.stopPropagation();
              enqueueEnd(artist.tracks);
            }}
          >
            <PlusIcon size={14} />
          </button>
          <button
            type="button"
            className="xe_album-card__play"
            disabled={remoteLocked}
            title="Play artist"
            onClick={(event) => {
              event.stopPropagation();
              playNow(artist.tracks, 0);
            }}
          >
            <PlayIcon size={18} />
          </button>
        </div>
      </div>
      <span className="xe_album-card__title">{artist.name}</span>
      <span className="xe_album-card__artist">{artist_meta(artist)}</span>
    </div>
  );
}

export function ArtistsPage() {
  const { tracks } = useLibrary();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [{ sort, direction }, setSortState] = useState(loadSort);
  const [menu, setMenu] = useState<{ x: number; y: number; artist: ArtistGroup } | null>(null);
  const { buildMenu } = useArtistMenu();
  const [view, set_view] = useState<ArtistsView>(load_view);
  const scroll_ref = useScrollRestoration();
  usePageTitle('Artists');

  const change_view = (value: ArtistsView) => {
    set_view(value);
    try {
      localStorage.setItem(VIEW_KEY, value);
    } catch {
      null;
    }
  };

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
        <div className="xe_view-toggle">
          <button
            type="button"
            className={`xe_icon-btn${view === 'list' ? ' xe_icon-btn--active' : ''}`}
            title="List view"
            onClick={() => change_view('list')}
          >
            <ListIcon size={16} />
          </button>
          <button
            type="button"
            className={`xe_icon-btn${view === 'grid' ? ' xe_icon-btn--active' : ''}`}
            title="Grid view"
            onClick={() => change_view('grid')}
          >
            <GridIcon size={16} />
          </button>
        </div>
        <span className="xe_page__meta">{artists.length} artists</span>
      </div>
      <ScanStatusBanner />
      {visible.length === 0 ? (
        <LibraryNote>{tracks.length === 0 ? 'Your library is empty!' : 'No artists match...'}</LibraryNote>
      ) : (
        <div className="xe_page__scroll" ref={scroll_ref}>
          {view === 'list' ? (
            paged.map((a) => (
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
                <span className="xe_artist-row__meta">{artist_meta(a)}</span>
              </button>
            ))
          ) : (
            <div className="xe_album-grid xe_album-grid--artists">
              {paged.map((a) => (
                <ArtistCard
                  key={a.name}
                  artist={a}
                  on_open={() => navigate(`/artists/${toSlugParam(a.name)}`)}
                  on_menu={(x, y) => setMenu({ x, y, artist: a })}
                />
              ))}
            </div>
          )}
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
