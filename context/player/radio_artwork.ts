import { useEffect, useState } from 'react';
import { station_artwork_url, type radio_station_record } from '../../api/radio_browser';
import { optimizeCoverImage } from '../../utils/cover_image';
import { use_online } from '../../hooks/online_status';

export function use_radio_artwork(station: radio_station_record | null): string | null | undefined {
  const online = use_online();
  const key = station?.favicon ? `${station.stationuuid}:${station.favicon}` : '';
  const source = station?.favicon ? station_artwork_url(station) : '';
  const [artwork, set_artwork] = useState<{ key: string; url: string | null } | null>(null);

  useEffect(() => {
    if (!online) {
      set_artwork(null);
      return;
    }
    if (!source) return;
    const controller = new AbortController();
    let object_url: string | null = null;
    void (async () => {
      let optimized: Blob | null = null;
      try {
        const response = await fetch(source, { signal: controller.signal });
        const blob = response.ok ? await response.blob() : null;
        if (blob?.type.startsWith('image/')) optimized = await optimizeCoverImage(blob);
      } catch {
        optimized = null;
      }
      if (controller.signal.aborted) return;
      object_url = optimized ? URL.createObjectURL(optimized) : null;
      set_artwork({ key, url: object_url });
    })();
    return () => {
      controller.abort();
      if (object_url) URL.revokeObjectURL(object_url);
    };
  }, [key, source, online]);

  if (!online || !source) return null;
  return artwork?.key === key ? artwork.url : undefined;
}
