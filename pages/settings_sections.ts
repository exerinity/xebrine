import type { ComponentType } from 'react';
import {
  SettingsAccessibilityIcon,
  SettingsAllIcon,
  SettingsAppearanceIcon,
  LyricsIcon,
  SettingsHomeLayoutIcon,
  SettingsIcon,
  SettingsKillSwitchesIcon,
  SettingsLibraryIcon,
  SettingsMiscellaneousIcon,
  SettingsPlaybackIcon,
  SettingsShareSettingsIcon
} from '../components/icons';

export type SettingsSectionId =
  | 'all'
  | 'preferences'
  | 'lyrics'
  | 'appearance'
  | 'home'
  | 'library'
  | 'playback'
  | 'a11y'
  | 'miscellaneous'
  | 'kill'
  | 'man';

type SectionIcon = ComponentType<{ size?: number }>;

export const SETTINGS_SECTIONS: { id: SettingsSectionId; label: string; icon: SectionIcon }[] = [
  { id: 'preferences', label: 'Main preferences', icon: SettingsIcon },
  { id: 'lyrics', label: 'Lyrics settings', icon: LyricsIcon },
  { id: 'appearance', label: 'Appearance', icon: SettingsAppearanceIcon },
  { id: 'home', label: 'Home layout', icon: SettingsHomeLayoutIcon },
  { id: 'library', label: 'Library settings', icon: SettingsLibraryIcon },
  { id: 'playback', label: 'Playback settings', icon: SettingsPlaybackIcon },
  { id: 'a11y', label: 'Accessibility', icon: SettingsAccessibilityIcon },
  { id: 'miscellaneous', label: 'Miscellaneous', icon: SettingsMiscellaneousIcon },
  { id: 'kill', label: 'Kill switches', icon: SettingsKillSwitchesIcon },
  { id: 'man', label: 'Manage settings', icon: SettingsShareSettingsIcon },
  { id: 'all', label: 'All settings', icon: SettingsAllIcon }
];

export function settingsSectionPath(id: SettingsSectionId): string {
  return id === 'all' ? '/settings/settings' : `/settings/${id}`;
}

export function settingsSectionIdFromPath(pathname: string): SettingsSectionId {
  if (!pathname.startsWith('/settings/')) {
    return 'preferences';
  }
  const segment = pathname.slice('/settings/'.length).split('/')[0];
  if (segment === 'settings') {
    return 'all';
  }
  const found = SETTINGS_SECTIONS.find((s) => s.id === segment);
  return found?.id ?? 'preferences';
}

export function settingsPageBackdropItem(
  pathname: string
): { path: string; icon: SectionIcon } | null {
  if (pathname !== '/settings' && !pathname.startsWith('/settings/')) {
    return null;
  }
  const active = settingsSectionIdFromPath(pathname === '/settings' ? '/settings/preferences' : pathname);
  const section = SETTINGS_SECTIONS.find((s) => s.id === active) ?? SETTINGS_SECTIONS[0];
  return {
    path: settingsSectionPath(section.id),
    icon: section.icon
  };
}