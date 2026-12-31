import { useEffect, useState } from 'react';
import { useLibrary } from '../context/library_context';
import { getAlbumArt } from '../management/covers';

export function useAlbumArt(key, sample, full_size = false) {
  const { getFile } = useLibrary();
  const [url, setUrl] = useState(/** @type {string | null | undefined} */ (undefined));

  useEffect(() => {
    setUrl(sample ? undefined : null);
    if (!sample) return;
    let alive = true;
    getAlbumArt(key, sample, getFile, !full_size).then((resolved) => {
      if (alive) setUrl(resolved);
    });
    return () => {
      alive = false;
    };
  }, [key, sample?.id, full_size]);

  return url;
}
