import type { ComponentType } from 'react';
import {
  AboutThanksIcon,
  AboutCoolStatsIcon,
  AboutHotkeysIcon,
  AboutInfoIcon,
  AboutInstallIcon,
  AboutReleaseNotesIcon,
  AboutRichStatsIcon
} from '../components/icons';

export type AboutSectionId =
  | 'info'
  | 'stats'
  | 'rich'
  | 'thanks'
  | 'hotkeys'
  | 'install'
  | 'release_notes';

type SectionIcon = ComponentType<{ size?: number }>;

export const ABOUT_SECTIONS: { id: AboutSectionId; label: string; icon: SectionIcon }[] = [
  { id: 'info', label: 'About Xebrine', icon: AboutInfoIcon },
  { id: 'stats', label: 'Cool stats', icon: AboutCoolStatsIcon },
  { id: 'rich', label: 'Rich stats', icon: AboutRichStatsIcon },
  { id: 'thanks', label: 'Thanks', icon: AboutThanksIcon },
  { id: 'hotkeys', label: 'Hotkeys', icon: AboutHotkeysIcon },
  { id: 'install', label: 'Install', icon: AboutInstallIcon },
  { id: 'release_notes', label: 'Release notes', icon: AboutReleaseNotesIcon }
];

export function aboutSectionPath(id: AboutSectionId): string {
  return id === 'release_notes' ? '/about/release_notes' : `/about/${id}`;
}

export function aboutSectionIdFromPath(pathname: string): AboutSectionId | null {
  if (pathname === '/about') {
    return 'info';
  }
  if (!pathname.startsWith('/about/')) {
    return null;
  }
  const segment = pathname.slice('/about/'.length).split('/')[0];
  return ABOUT_SECTIONS.find((s) => s.id === segment)?.id ?? null;
}

export function aboutPageBackdropItem(
  pathname: string
): { path: string; icon: SectionIcon } | null {
  const active = aboutSectionIdFromPath(pathname);
  if (!active) {
    return null;
  }
  const section = ABOUT_SECTIONS.find((s) => s.id === active) ?? ABOUT_SECTIONS[0];
  const path = pathname === '/about' ? '/about' : aboutSectionPath(section.id);
  return { path, icon: section.icon };
}