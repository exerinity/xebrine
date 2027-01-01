export type ThemeId =
  | 'adaptive'
  | 'dim'
  | 'purple'
  | 'lights-out'
  | 'fullylo'
  | 'high-contrast'
  | 'red'
  | 'green';

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  swatch: [bg: string, panel: string, text: string];
}

export const THEMES: ThemeMeta[] = [
  { id: 'adaptive', label: 'Adaptive', swatch: ['#05070d', '#171d2a', '#9b82f3'] },
  { id: 'dim', label: 'Dim', swatch: ['#121212', '#1f1f1f', '#d0d0d0'] },
  { id: 'purple', label: 'Purple', swatch: ['#05000b', '#180a28', '#c8c0dc'] },
  { id: 'lights-out', label: 'Lights out', swatch: ['#000000', '#111111', '#cfcfcf'] },
  { id: 'fullylo', label: 'Fully lights out', swatch: ['#000000', '#171717', '#cfcfcf'] },
  { id: 'high-contrast', label: 'High contrast', swatch: ['#000000', '#000000', '#ffffff'] },
  { id: 'red', label: 'Red', swatch: ['#150000', '#2a0000', '#d9a9a9'] },
  { id: 'green', label: 'Green', swatch: ['#00140e', '#002d22', '#a2c4b0'] }
];

export const FS_BG_PRESETS: { label: string; blur: number; saturate: number }[] = [
  { label: 'None', blur: 0, saturate: 1 },
  { label: 'Cinematic', blur: 56, saturate: 1.35 },
  { label: 'Vague', blur: 32, saturate: 1.1 },
  { label: 'Dramatic', blur: 80, saturate: 1.9 },
  { label: 'Maximum', blur: 120, saturate: 3 }
];

const VALID_IDS = new Set<ThemeId>(THEMES.map((t) => t.id));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && VALID_IDS.has(value as ThemeId);
}
