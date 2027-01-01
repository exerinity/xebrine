import { createElement, lazy, startTransition, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import { useLibrary } from '../context/library_context';
import { getAlbumArt } from '../management/covers';
import { ChunkBoundary } from '../components/chunk_boundary';
import {
  CopyIcon,
  DiscIcon,
  PersonIcon,
  PlayIcon,
  PlayNextIcon,
  PlusIcon,
} from '../components/icons';
import type { ContextMenuItem } from '../components/context_menu';
import { displayArtist } from '../utils/groups';
import { search_menu_item } from '../utils/search_menu';
import { toSlugParam } from '../utils/slug';
import { toast } from '../utils/toast';
import type { PlaybackSource, TrackMeta } from '../types';

const CoverModal = lazy(() => import('../components/cover_modal').then((mod) => ({ default: mod.CoverModal })));

const MENU_ICON_SIZE = 16;

const menu_icon = (icon: typeof PlayIcon) => createElement(icon, { size: MENU_ICON_SIZE });

function copy(text: string, label: string) {
  navigator.clipboard
    .writeText(text)
    .then(() => toast.success(`Copied the ${label}`, 800))
    .catch(() => toast.error(`Couldn't copy the ${label}`));
}

export function useTrackMenu() {
  const { playNow, enqueueNext, enqueueEnd } = usePlayer();
  const { settings } = useSettings();
  const { getFile } = useLibrary();
  const navigate = useNavigate();
  const [cover_track, set_cover_track] = useState<TrackMeta | null>(null);
  const [cover_url, set_cover_url] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    set_cover_url(null);
    if (cover_track) {
      getAlbumArt(`track:${cover_track.id}`, cover_track, getFile).then((url) => {
        if (active) startTransition(() => set_cover_url(url));
      });
    }
    return () => {
      active = false;
    };
  }, [cover_track, getFile]);

  const cover_modal = createElement(
    ChunkBoundary,
    { reset_key: cover_track, on_fail: () => set_cover_track(null) },
    cover_track && cover_url
      ? createElement(CoverModal, {
          src: cover_url,
          alt: `${cover_track.title} cover`,
          onClose: () => set_cover_track(null)
        })
      : null
  );

  const goToArtist = (track: TrackMeta) => navigate(`/artists/${toSlugParam(displayArtist(track))}`);

  const goToAlbum = (track: TrackMeta) => {
    const albumArtist = displayArtist(track);
    navigate(`/albums/by:${toSlugParam(albumArtist)}/${toSlugParam(track.album)}`, {
      state: { from: `/artists/${toSlugParam(albumArtist)}` }
    });
  };

  const buildMenu = (
    track: TrackMeta,
    onPlayNow?: () => void,
    source?: PlaybackSource
  ): ContextMenuItem[] => [
    {
      label: 'Play now',
      heading: 'Enqueue track...',
      icon: menu_icon(PlayIcon),
      onSelect: onPlayNow ?? (() => playNow([track], 0, source))
    },
    { label: 'Play next', icon: menu_icon(PlayNextIcon), onSelect: () => enqueueNext([track], source) },
    { label: 'Enqueue', icon: menu_icon(PlusIcon), onSelect: () => enqueueEnd([track], source) },
    {
      label: 'Copy title',
      heading: 'Copy metadata...',
      icon: menu_icon(CopyIcon),
      onSelect: () => copy(track.title, 'title')
    },
    { label: 'Copy info', icon: menu_icon(CopyIcon), onSelect: () => copy(`${track.title} by ${track.artist}`, 'info') },
    {
      label: 'Go to album',
      heading: 'Navigation...',
      icon: menu_icon(DiscIcon),
      onSelect: () => goToAlbum(track)
    },
    { label: 'Go to artist', icon: menu_icon(PersonIcon), onSelect: () => goToArtist(track) },
    {
      ...search_menu_item(
        `${track.title} by ${track.artist}`,
        settings.searchEngine,
        settings.customSearchUrl
      ),
      separatorBefore: true
    },
    ...(track.hasCoverArt
      ? [{ label: 'Open cover art', icon: menu_icon(DiscIcon), onSelect: () => set_cover_track(track) }]
      : [])
  ];

  return { buildMenu, goToArtist, goToAlbum, cover_modal };
}
