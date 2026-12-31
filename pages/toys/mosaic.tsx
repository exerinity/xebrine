import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackIcon, DownloadIcon, ShuffleIcon } from '../../components/icons';
import { LibraryNote } from '../../components/library_note';
import { Slider } from '../../components/slider';
import { Spinner } from '../../components/spinner';
import { useLibrary } from '../../context/library_context';
import { page_header_ref } from '../../hooks/page_header';
import { usePageTitle } from '../../hooks/page_title';
import { getAlbumArt } from '../../management/covers';
import { jumble } from '../../queue/shuffle';
import { THUMB_COVER_EDGE } from '../../utils/cover_image';
import { format_elapsed } from '../../utils/format';
import { groupAlbums, type AlbumGroup } from '../../utils/groups';
import { mosaic_cover_edge, render_mosaic } from '../../utils/mosaic';
import { toast } from '../../utils/toast';

const MIN_COLUMNS = 1;
const MAX_COLUMNS = 72;
const DEFAULT_COLUMNS = 6;
const MIN_ROWS = 2;
const MAX_ROWS = 84;
const DEFAULT_ROWS = 6;
const COVER_BATCH = 24;

interface MosaicCover {
  album: AlbumGroup;
  url: string;
}

export function MosaicPage() {
  const { tracks, getFile } = useLibrary();
  const navigate = useNavigate();
  const albums = useMemo(() => groupAlbums(tracks), [tracks]);
  const [order, set_order] = useState<AlbumGroup[]>([]);
  const [covers, set_covers] = useState<MosaicCover[]>([]);
  const [no_covers, set_no_covers] = useState(false);
  const [assembled, set_assembled] = useState<{ covers: number; time: number } | null>(null);
  const [columns, set_columns] = useState(DEFAULT_COLUMNS);
  const [rows, set_rows] = useState(DEFAULT_ROWS);
  const [saving, set_saving] = useState(false);
  const count = columns * rows;
  const ready = covers.length >= count;
  usePageTitle(['Mosaic', 'Toys']);

  const shuffle = () => {
    set_covers([]);
    set_no_covers(false);
    set_order(jumble(albums));
  };

  useEffect(() => {
    if (order.length === 0 && albums.length > 0) shuffle();
  }, [albums]);

  useEffect(() => {
    if (order.length === 0) return;
    let alive = true;
    const load = async () => {
      const started_at = performance.now();
      const found: MosaicCover[] = [];
      for (let i = 0; i < order.length && found.length < count; i += COVER_BATCH) {
        const batch = order.slice(i, i + COVER_BATCH);
        const urls = await Promise.all(
          batch.map((album) => getAlbumArt(album.key, album.tracks[0], getFile, true))
        );
        if (!alive) return;
        batch.forEach((album, index) => {
          const url = urls[index];
          if (url) found.push({ album, url });
        });
        set_covers((prev) => (found.length > prev.length ? [...found] : prev));
      }
      set_no_covers(found.length === 0);
      if (found.length === 0) return;
      set_covers((prev) => {
        if (prev.length >= count) return prev;
        const next = [...prev];
        while (next.length < count) next.push(...jumble(found));
        return next;
      });
      set_assembled({ covers: count, time: performance.now() - started_at });
    };
    void load();
    return () => {
      alive = false;
    };
  }, [order, count, getFile]);

  const download = async () => {
    set_saving(true);
    try {
      const full_size = mosaic_cover_edge(columns, rows) > THUMB_COVER_EDGE;
      const urls = await Promise.all(
        covers.slice(0, count).map(async ({ album, url }) =>
          full_size ? (await getAlbumArt(album.key, album.tracks[0], getFile)) ?? url : url
        )
      );
      const url = URL.createObjectURL(await render_mosaic(urls, columns, rows));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Xebrine mosaic (${columns}x${rows}).jpg`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Couldn't save");
    } finally {
      set_saving(false);
    }
  };

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <button type="button" className="xe_btn xe_btn--quiet xe_btn--back" onClick={() => navigate('/toys')}>
          <BackIcon size={16} />
          Back
        </button>
        <h1 className="xe_page__title">Album cover mosaic</h1>
      </div>

      {albums.length === 0 ? (
        <LibraryNote>Your library is empty! Import some songs first</LibraryNote>
      ) : (
        <div className="xe_page__scroll">
          <div className="xe_mosaic__controls">
            <div className="xe_mosaic__size">
              <div className="xe_mosaic__sliders">
                <div className="xe_settings__slider-row">
                  <Slider
                    value={columns}
                    min={MIN_COLUMNS}
                    max={MAX_COLUMNS}
                    wheelStep={1}
                    resetTo={DEFAULT_COLUMNS}
                    onChange={(v) => set_columns(Math.round(v))}
                    ariaLabel="Mosaic columns"
                  />
                  <span className="xe_settings__slider-value xe_settings__slider-value--label">
                    {columns} column{columns === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="xe_settings__slider-row">
                  <Slider
                    value={rows}
                    min={MIN_ROWS}
                    max={MAX_ROWS}
                    wheelStep={1}
                    resetTo={DEFAULT_ROWS}
                    onChange={(v) => set_rows(Math.round(v))}
                    ariaLabel="Mosaic rows"
                  />
                  <span className="xe_settings__slider-value xe_settings__slider-value--label">{rows} rows</span>
                </div>
              </div>
              <span className="xe_mosaic__count">= {count} covers</span>
            </div>
            <div className="xe_settings__actions">
              <button type="button" className="xe_btn" onClick={shuffle}>
                <ShuffleIcon size={14} />
                Shuffle
              </button>
              <button
                type="button"
                className="xe_btn xe_btn--accent"
                onClick={() => void download()}
                disabled={!ready || saving}
              >
                <DownloadIcon size={14} />
                Download
              </button>
              {(saving || (!ready && !no_covers)) && (
                <span className="xe_mosaic__status">
                  <Spinner size={14} />
                  {saving ? 'Rendering...' : 'Loading...'}
                </span>
              )}
              {ready && assembled && !saving && (
                <span className="xe_mosaic__status">
                  Assembled {assembled.covers} covers in {format_elapsed(assembled.time)}
                </span>
              )}
            </div>
          </div>
          {no_covers ? (
            <p className="xe_empty-note">Couldn't load any covers from your albums...</p>
          ) : (
            <div
              className="xe_mosaic"
              style={{ '--mosaic-columns': columns, '--mosaic-rows': rows } as CSSProperties}
            >
              {covers.slice(0, count).map(({ album, url }, index) => (
                <img key={index} src={url} alt="" title={`${album.album} by ${album.artist}`} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
