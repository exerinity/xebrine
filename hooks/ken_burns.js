import { useEffect, useRef } from 'react';
import { clamp } from '../utils/format';

export const KEN_BURNS_MIN_INTENSITY = 0.2;
export const KEN_BURNS_MAX_INTENSITY = 5;
export const KEN_BURNS_DEFAULT_INTENSITY = 2;

const ZOOM = 1.5;
const ZOOM_SWAY = 0.15;
const PATH_SWAY = 0.1;
const PAN_SPEED = 0.0375;
const CORNER_EASE = 0.3;
const MAX_BLUR_MARGIN = 0.1;
const MAX_FRAME_SECONDS = 0.1;

export function useKenBurns(ref, enabled, intensity, blur) {
  const path_ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    const speed = clamp(intensity, KEN_BURNS_MIN_INTENSITY, KEN_BURNS_MAX_INTENSITY);
    path_ref.current ??= { angle: Math.random() * Math.PI * 2, clock: Math.random() * 1000 };
    const path = path_ref.current;
    let last = null;
    let raf = 0;

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const elapsed = last === null ? 0 : Math.min(MAX_FRAME_SECONDS, (now - last) / 1000) * speed;
      last = now;

      const width = el.offsetWidth;
      const height = el.offsetHeight;
      if (!width || !height) return;

      path.clock += elapsed;
      const size = Math.max(width, height);
      const zoom = ZOOM + ZOOM_SWAY * Math.sin(path.clock * 0.045);
      const margin = Math.min(blur, size * MAX_BLUR_MARGIN) * zoom;
      const reach_x = (size * zoom - width) / 2 - margin;
      const reach_y = (size * zoom - height) / 2 - margin;
      const waves_x = width >= height ? 3 : 2;
      const waves_y = 5 - waves_x;
      const sway = PATH_SWAY * Math.sin(path.clock * 0.037);

      const slope = Math.hypot(
        waves_x * reach_x * Math.cos(waves_x * path.angle + sway),
        waves_y * reach_y * Math.cos(waves_y * path.angle)
      );
      const usual_slope = Math.hypot(waves_x * reach_x, waves_y * reach_y) / Math.SQRT2;
      const pace = 1 + 0.25 * Math.sin(path.clock * 0.31) + 0.15 * Math.sin(path.clock * 0.53);
      const distance = elapsed * PAN_SPEED * Math.hypot(reach_x, reach_y) * pace * (slope / usual_slope) ** CORNER_EASE;
      path.angle += distance / slope;

      const x = reach_x * Math.sin(waves_x * path.angle + sway);
      const y = reach_y * Math.sin(waves_y * path.angle);
      el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${zoom.toFixed(4)})`;
    };

    el.style.willChange = 'transform';
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      el.style.willChange = '';
      el.style.transform = '';
    };
  }, [ref, enabled, intensity, blur]);
}
