import { lazy, startTransition, useMemo, useState, type MouseEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useLibrary } from '../context/library_context';
import { usePlayer } from '../context/player';
import { groupAlbums } from '../utils/groups';
import { intelligentShuffle } from '../queue/shuffle';
import { getRecentIds } from '../queue/history';
import { useAlbumArt } from '../hooks/album_art';
import { useAlbumMenu } from '../hooks/album_menu';
import { ChunkBoundary } from '../components/chunk_boundary';
import { ContextMenu } from '../components/context_menu';
import { LibraryNote } from '../components/library_note';
import { TrackList } from '../components/track_list';
import { BackIcon, PlayIcon, ShuffleIcon } from '../components/icons';
import { formatTime } from '../utils/format';
import { CoverPlaceholder } from '../components/cover_placeholder';
import { slugify, toSlugParam } from '../utils/slug';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';
import { toast } from '../utils/toast';

const CoverModal = lazy(() => import('../components/cover_modal').then((mod) => ({ default: mod.CoverModal })));

export function AlbumDetailPage() {
  const { artistName = '', albumName = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { tracks } = useLibrary();
  const { playNow, remoteLocked } = usePlayer();
  const [coverOpen, setCoverOpen] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const { buildMenu } = useAlbumMenu();

  const albums = useMemo(() => groupAlbums(tracks), [tracks]);
  const artistSlug = artistName.toLowerCase().replace(/^by:/, '');
  const album = useMemo(
    () =>
      albums.find(
        (a) => slugify(a.artist) === artistSlug && slugify(a.album) === albumName.toLowerCase()
      ),
    [albums, artistSlug, albumName]
  );

  usePageTitle(album ? [album.album, 'Albums'] : 'Albums');

  const art = useAlbumArt(album?.key ?? '', album?.tracks[0], true);
  const cameFrom = (location.state as { from?: string } | null)?.from;
  const backTarget = cameFrom ?? (album ? `/artists/${toSlugParam(album.artist)}` : '/albums');
  const backLabel = cameFrom === '/albums' ? 'Albums' : album?.artist || 'Back';

  if (!album) {
    return (
      <div className="xe_page">
        <div className="xe_page__toolbar">
          <button type="button" className="xe_btn xe_btn--quiet xe_btn--back" onClick={() => navigate(backTarget)}>
            <BackIcon size={16} />
            {backLabel}
          </button>
        </div>
        <LibraryNote>No results for that album</LibraryNote>
      </div>
    );
  }

  const copyTitle = () => {
    navigator.clipboard
      .writeText(album.album)
      .then(() => toast.success('Copied the album title', 800))
      .catch(() => toast.error("Couldn't copy the album title"));
  };

  const total = album.tracks.reduce((sum, t) => sum + t.duration, 0);
  const shuffle = () =>
    playNow(
      intelligentShuffle(album.tracks, (t) => ({ id: t.id, artist: t.artist }), getRecentIds()),
      0
    );

  const openAlbumMenu = (e: MouseEvent) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY });
  };

  return (
    <div className="xe_page">
      <div className="xe_page__header" ref={page_header_ref}>
        <div className="xe_page__toolbar">
          <button type="button" className="xe_btn xe_btn--quiet xe_btn--back" onClick={() => navigate(backTarget)}>
            <BackIcon size={16} />
            {backLabel}
          </button>
        </div>
        <div className="xe_album-hero">
          <button
            type="button"
            className="xe_album-hero__art"
            onClick={() => art && startTransition(() => setCoverOpen(true))}
            onContextMenu={openAlbumMenu}
            disabled={!art}
            title={art ? 'Enlarge cover (right-click for options)' : undefined}
          >
            {art ? <img src={art} alt="" /> : <CoverPlaceholder loading={art === undefined} size={48} />}
          </button>
          <div className="xe_album-hero__info">
            <h1 className="xe_album-hero__title">
              <button
                type="button"
                className="xe_album-hero__title-btn"
                title="Copy album title (right-click for options)"
                onClick={copyTitle}
                onContextMenu={openAlbumMenu}
              >
                {album.album}
              </button>
            </h1>
            <p className="xe_album-hero__meta">
              <button
                type="button"
                className="xe_album-hero__artist-btn"
                title={`Go to ${album.artist}`}
                onClick={() => navigate(`/artists/${toSlugParam(album.artist)}`)}
              >
                by <strong>{album.artist}</strong>
              </button>
              {album.year ? ` / ${album.year}` : ''} / {album.tracks.length} track
              {album.tracks.length === 1 ? '' : 's'} / {formatTime(total)} total
            </p>
            <div className="xe_album-hero__actions">
              <button type="button" className="xe_btn xe_btn--accent" onClick={() => playNow(album.tracks, 0)} disabled={remoteLocked}>
                <PlayIcon size={14} />
                Play
              </button>
              {album.tracks.length > 1 && (
                <button type="button" className="xe_btn" onClick={shuffle} disabled={remoteLocked}>
                  <ShuffleIcon size={14} />
                  Shuffle
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="xe_page__scroll">
        <TrackList tracks={album.tracks} />
      </div>
      <ChunkBoundary reset_key={coverOpen} on_fail={() => setCoverOpen(false)}>
        {coverOpen && art && (
          <CoverModal src={art} alt={`${album.album} cover`} onClose={() => setCoverOpen(false)} />
        )}
      </ChunkBoundary>
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={buildMenu(album)} onClose={() => setMenu(null)} />
      )}
    </div>
  );
}
