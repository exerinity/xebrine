import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { WaveformLevels } from '../hooks/waveform';

const BAR_WIDTH = 2;
const BAR_STEP = 3;
const MIN_BAR_HEIGHT = 12;
const LOADING_WAVE_LENGTH = 120;

interface WaveformProps {
  levels: WaveformLevels;
  fraction: number;
  hover_fraction: number;
}

interface WaveformLayer {
  name: string;
  shown: number;
}

function bar_count(width: number): number {
  return Math.floor((width + BAR_STEP - BAR_WIDTH) / BAR_STEP);
}

function random_level(): number {
  return 0.3 + Math.random() * 0.7;
}

function waveform_path(levels: Float32Array, width: number, loudest = Math.max(...levels) || 1): string {
  const bars = bar_count(width);
  let path = '';
  for (let bar = 0; bar < bars; bar++) {
    const start = Math.floor((bar * levels.length) / bars);
    const end = Math.max(start + 1, Math.floor(((bar + 1) * levels.length) / bars));
    const level = Math.max(...levels.subarray(start, end)) / loudest;
    const height = Math.max(MIN_BAR_HEIGHT, level ** 1.5 * 100);
    path += `M${bar * BAR_STEP} ${((100 - height) / 2).toFixed(1)}h${BAR_WIDTH}v${height.toFixed(1)}h-${BAR_WIDTH}z`;
  }
  return path;
}

function loading_wave_path(): string {
  const top: string[] = [];
  const bottom: string[] = [];
  for (let x = 0; x <= LOADING_WAVE_LENGTH; x += BAR_STEP) {
    const half = (1 - Math.cos((x / LOADING_WAVE_LENGTH) * Math.PI * 2)) * 25;
    top.push(`${x} ${(50 - half).toFixed(1)}`);
    bottom.unshift(`${x} ${(50 + half).toFixed(1)}`);
  }
  return `M${[...top, ...bottom].join('L')}z`;
}

const LOADING_WAVE_PATH = loading_wave_path();

function LoadingWave({ width, layers }: { width: number; layers: WaveformLayer[] }) {
  const clip_id = useId();
  const at_right_ref = useRef(false);
  const [levels, set_levels] = useState(() => new Float32Array(bar_count(width)).map(random_level));
  const path = useMemo(() => waveform_path(levels, width, 1), [levels, width]);

  const randomize = () => {
    at_right_ref.current = !at_right_ref.current;
    const at_right = at_right_ref.current;
    const wave_bars = Math.ceil(LOADING_WAVE_LENGTH / BAR_STEP);
    set_levels((previous) =>
      previous.map((level, bar) => {
        const under_wave = at_right ? bar >= previous.length - wave_bars - 1 : bar <= wave_bars;
        return under_wave ? level : random_level();
      })
    );
  };

  return (
    <>
      <svg className="xe_waveform__clip" width="0" height="0">
        <clipPath id={clip_id} clipPathUnits="objectBoundingBox">
          <path d={path} transform={`scale(${1 / width} 0.01)`} />
        </clipPath>
      </svg>
      {layers.map(({ name, shown }) => (
        <div
          key={name}
          className={`xe_waveform__layer xe_waveform__layer--${name}`}
          style={{ clipPath: `inset(0 ${(1 - shown) * 100}% 0 0)` }}
        >
          <div className="xe_waveform__bars" style={{ clipPath: `url("#${clip_id}")` }}>
            <div className="xe_waveform__wave" onAnimationIteration={name === 'base' ? randomize : undefined}>
              <svg viewBox={`0 0 ${LOADING_WAVE_LENGTH} 100`} preserveAspectRatio="none">
                <path d={LOADING_WAVE_PATH} />
              </svg>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

export function Waveform({ levels, fraction, hover_fraction }: WaveformProps) {
  const waveform_ref = useRef<HTMLDivElement | null>(null);
  const [width, set_width] = useState(0);

  useLayoutEffect(() => {
    const el = waveform_ref.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => set_width(Math.round(entries[0].contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const loading = levels === 'loading';
  const path = useMemo(() => (levels === 'loading' ? '' : waveform_path(levels, width)), [levels, width]);
  const layers: WaveformLayer[] = [
    { name: 'base', shown: 1 },
    { name: 'hover', shown: hover_fraction },
    { name: 'played', shown: fraction }
  ];

  return (
    <div ref={waveform_ref} className={`xe_waveform${loading ? ' xe_waveform--loading' : ''}`} aria-hidden="true">
      {loading && width > 0 && <LoadingWave key={width} width={width} layers={layers} />}
      {!loading && width > 0 && layers.map(({ name, shown }) => (
        <svg
          key={name}
          className={`xe_waveform__layer xe_waveform__layer--${name}`}
          viewBox={`0 0 ${width} 100`}
          preserveAspectRatio="none"
          style={{ clipPath: `inset(0 ${(1 - shown) * 100}% 0 0)` }}
        >
          <path d={path} />
        </svg>
      ))}
    </div>
  );
}
