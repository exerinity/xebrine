import { MAX_COVER_EDGE } from './cover_image';
import { loadImage } from './share_card';

const MAX_MOSAIC_EDGE = 4096;

export function mosaic_cover_edge(columns: number, rows: number): number {
  return Math.min(MAX_COVER_EDGE, Math.floor(MAX_MOSAIC_EDGE / Math.max(columns, rows)));
}

export async function render_mosaic(covers: string[], columns: number, rows: number): Promise<Blob> {
  const size = mosaic_cover_edge(columns, rows);
  const canvas = document.createElement('canvas');
  canvas.width = columns * size;
  canvas.height = rows * size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');
  ctx.imageSmoothingQuality = 'high';

  for (let row = 0; row < rows; row++) {
    const images = await Promise.all(
      covers.slice(row * columns, (row + 1) * columns).map((cover) => loadImage(cover))
    );
    images.forEach((art, column) => {
      const side = Math.min(art.naturalWidth, art.naturalHeight);
      const sx = (art.naturalWidth - side) / 2;
      const sy = (art.naturalHeight - side) / 2;
      ctx.drawImage(art, sx, sy, side, side, column * size, row * size, size, size);
    });
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('could not render mosaic'))),
      'image/jpeg',
      0.92
    );
  });
}
