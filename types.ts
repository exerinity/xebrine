export interface BrowserFolderRecord {
  id: string;
  name: string;
  handle: FileSystemDirectoryHandle;
}

export interface ElectronFolderRecord {
  id: string;
  name: string;
  electronId: string;
}

export type FolderRecord = BrowserFolderRecord | ElectronFolderRecord;

export interface TrackMeta {
  id: string;
  folderId: string;
  relPath: string[];
  fileName: string;
  sizeBytes: number;
  lastModified?: number;
  title: string;
  artist: string;
  album: string;
  albumArtist?: string;
  duration: number;
  trackNo?: number;
  year?: number;
  genre?: string;
  hasTitleTag: boolean;
  hasArtistTag: boolean;
  hasAlbumTag: boolean;
  hasCoverArt: boolean;
}

export interface PlaylistRecord {
  id: string;
  folderId: string;
  relPath: string[];
  fileName: string;
  name: string;
  trackIds: string[];
}

export interface LyricWord {
  time: number;
  end: number | null;
  text: string;
}

export interface LyricLine {
  time: number | null;
  text: string;
  words?: LyricWord[];
}

export interface UnisonLyricsAttribution {
  videoId?: string;
  submitter?: {
    keyId?: string;
    displayName?: string;
  };
}

export interface Lyrics {
  synced: boolean;
  source: 'lrclib' | 'file' | 'unison';
  instrumental?: boolean;
  lines: LyricLine[];
  match?: 'strict' | 'lax';
  unison?: UnisonLyricsAttribution;
}

export interface StoredLyrics {
  trackId: string;
  lyrics: Lyrics;
}

export interface PlaybackSource {
  type: 'playlist';
  name: string;
}

export interface QueueItem {
  key: string;
  track: TrackMeta;
  source?: PlaybackSource;
}
