import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import type { FolderRecord, PlaylistRecord, TrackMeta } from '../types';
import { dbDelete, dbGetAll, dbPut, dbWriteBatch } from '../management/db';
import {
  getTrackFile,
  hasReadPermission,
  requestReadPermission,
  scanFolder,
  type SkippedFile
} from '../management/library';
import { format_elapsed } from '../utils/format';
import { shouldIgnoreTrack } from '../utils/ignore_rules';
import { toast } from '../utils/toast';
import { electron } from '../utils/electron';
import { useSettings } from './settings_context';

interface ScanProgress {
  folderName: string;
  currentFilePath: string;
  done: number;
  total: number;
  omitted: number;
  audioSeconds: number;
  discovering: boolean;
}

export interface ScanReport {
  folderName: string;
  skipped: SkippedFile[];
}

interface LibraryContextValue {
  folders: FolderRecord[];
  tracks: TrackMeta[];
  playlists: PlaylistRecord[];
  initializing: boolean;
  scanning: ScanProgress | null;
  scanReport: ScanReport | null;
  permissionNeeded: boolean;
  supported: boolean;
  addFolder(): Promise<void>;
  removeFolder(folderId: string): Promise<void>;
  rescanFolder(folderId: string): Promise<void>;
  scanNewFiles(folderId: string): Promise<void>;
  stopScan(): void;
  dismissScanReport(): void;
  restoreAccess(): Promise<void>;
  getFile(track: TrackMeta): Promise<File>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

function count_label(count: number, word: string): string {
  return `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;
}

function has_changes<T extends { id: string }>(records: readonly T[], previous: readonly T[]): boolean {
  const previous_by_id = new Map(previous.map((record) => [record.id, record]));
  return records.some((record) => JSON.stringify(record) !== JSON.stringify(previous_by_id.get(record.id)));
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [tracks, setTracks] = useState<TrackMeta[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [initializing, set_initializing] = useState(true);
  const [scanning, setScanning] = useState<ScanProgress | null>(null);
  const [scanReport, setScanReport] = useState<ScanReport | null>(null);
  const [permissionNeeded, setPermissionNeeded] = useState(false);
  const supported = electron !== null || typeof window.showDirectoryPicker === 'function';

  const visibleTracks = useMemo(
    () => tracks.filter((t) => !shouldIgnoreTrack(t, settings.ignoreRules)),
    [tracks, settings.ignoreRules]
  );

  const foldersRef = useRef(folders);
  foldersRef.current = folders;
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const playlistsRef = useRef(playlists);
  playlistsRef.current = playlists;
  const scanAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [storedFolders, storedTracks, storedPlaylists] = await Promise.all([
        dbGetAll<FolderRecord>('folders'),
        dbGetAll<TrackMeta>('tracks'),
        dbGetAll<PlaylistRecord>('playlists')
      ]).catch((error) => {
        if (!cancelled) set_initializing(false);
        throw error;
      });
      if (cancelled) return;
      foldersRef.current = storedFolders;
      tracksRef.current = storedTracks;
      playlistsRef.current = storedPlaylists;
      setFolders(storedFolders);
      setTracks(storedTracks);
      setPlaylists(storedPlaylists);
      set_initializing(false);
      for (const folder of storedFolders) {
        if (!(await hasReadPermission(folder))) {
          if (!cancelled) setPermissionNeeded(true);
          break;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runScan = useCallback(
    async (folder: FolderRecord, mode: 'full' | 'new' = 'full') => {
      const started_at = performance.now();
      const controller = new AbortController();
      scanAbortRef.current = controller;
      setScanning({
        folderName: folder.name,
        currentFilePath: '',
        done: 0,
        total: 0,
        omitted: 0,
        audioSeconds: 0,
        discovering: true
      });
      setScanReport(null);
      try {
        const folderTracks = tracksRef.current.filter(
          (track) => track.folderId === folder.id
        );
        const {
          tracks: scanned,
          playlists: scannedPlaylists,
          changedTracks,
          removedTrackIds,
          skipped,
          excluded,
          aborted,
          complete
        } = await scanFolder(folder, settings.ignoreRules, {
          mode,
          existingTracks: folderTracks,
          signal: controller.signal,
          onProgress: (progress) => {
            setScanning({
              folderName: folder.name,
              ...progress
            });
          }
        });
        const scannedIds = new Set(scanned.map((t) => t.id));
        const isRescan = folderTracks.length > 0;
        const prevCount = folderTracks.filter(
          (t) => !shouldIgnoreTrack(t, settings.ignoreRules)
        ).length;

        const unseen = folderTracks.filter((t) => !scannedIds.has(t.id));
        const kept = mode === 'new' || aborted || !complete ? unseen : [];
        await dbWriteBatch('tracks', changedTracks, removedTrackIds);
        await dbWriteBatch('analysis', [], removedTrackIds);
        await dbWriteBatch('waveforms', [], removedTrackIds);
        const folderResult = mode === 'new' ? [...folderTracks, ...scanned] : [...scanned, ...kept];
        const nextTracks = [
          ...tracksRef.current.filter((track) => track.folderId !== folder.id),
          ...folderResult
        ];
        tracksRef.current = nextTracks;
        setTracks(nextTracks);

        const previousPlaylists = playlistsRef.current.filter(
          (playlist) => playlist.folderId === folder.id
        );
        if (complete && !aborted) {
          const nextPlaylistIds = new Set(scannedPlaylists.map((playlist) => playlist.id));
          await dbWriteBatch(
            'playlists',
            scannedPlaylists,
            previousPlaylists
              .filter((playlist) => !nextPlaylistIds.has(playlist.id))
              .map((playlist) => playlist.id)
          );
          const nextPlaylists = [
            ...playlistsRef.current.filter((playlist) => playlist.folderId !== folder.id),
            ...scannedPlaylists
          ];
          playlistsRef.current = nextPlaylists;
          setPlaylists(nextPlaylists);
        }

        const includedTracks = folderResult.filter(
          (track) => !shouldIgnoreTrack(track, settings.ignoreRules)
        );
        const found = includedTracks.length;
        const added = scanned.filter((t) => !shouldIgnoreTrack(t, settings.ignoreRules)).length;
        const tracks_changed =
          mode === 'new'
            ? added > 0
            : !isRescan || removedTrackIds.length > 0 || has_changes(changedTracks, folderTracks);
        const playlists_changed =
          complete &&
          (scannedPlaylists.length !== previousPlaylists.length || has_changes(scannedPlaylists, previousPlaylists));
        const elapsed = format_elapsed(performance.now() - started_at);
        if (aborted) {
          toast.info(
            mode === 'new'
              ? `Stopped after adding ${count_label(added, 'new track')}`
              : `Stopped scanning with ${count_label(found, 'track')}`
          );
        } else if (!tracks_changed && !playlists_changed) {
          toast.info('Nothing new found');
        } else if (mode === 'new') {
          toast.success(
            added === 0
              ? `Updated playlists from ${folder.name} in ${elapsed}`
              : `Added ${count_label(added, 'new track')} from ${folder.name} in ${elapsed}`
          );
        } else {
          const delta = found - prevCount;
          const change = isRescan && delta !== 0 ? ` (${delta > 0 ? '+' : ''}${delta.toLocaleString()})` : '';
          const details = [
            `${count_label(found, 'track')}${change}`,
            ...(scannedPlaylists.length > 0 ? [count_label(scannedPlaylists.length, 'playlist')] : []),
            ...(excluded > 0 ? [`${excluded.toLocaleString()} ignored`] : [])
          ];
          toast.success(`Scanned ${folder.name} in ${elapsed}: ${details.join(', ')}`);
        }
        if (skipped.length > 0) setScanReport({ folderName: folder.name, skipped });
      } catch (err) {
        toast.error(`Scanning "${folder.name}" failed: ${err instanceof Error ? err.message : 'unknown error'}`);
      } finally {
        scanAbortRef.current = null;
        setScanning(null);
      }
    },
    [settings.ignoreRules]
  );

  const stopScan = useCallback(() => {
    scanAbortRef.current?.abort();
  }, []);

  const dismissScanReport = useCallback(() => {
    setScanReport(null);
  }, []);

  const addFolder = useCallback(async () => {
    let folder: FolderRecord | null = null;
    let electronId: string | null = null;
    try {
      if (electron) {
        const selected = await electron.pickDirectory();
        if (!selected) return;
        electronId = selected.id;
        folder = {
          id: crypto.randomUUID(),
          name: selected.name,
          electronId: selected.id
        };
      } else {
        const handle = await window.showDirectoryPicker({ id: 'xebrine-music', mode: 'read' });
        folder = { id: crypto.randomUUID(), name: handle.name, handle };
      }
      const selectedFolder = folder;
      await dbPut('folders', selectedFolder);
      setFolders((prev) => [...prev, selectedFolder]);
      await runScan(selectedFolder);
    } catch (err) {
      if (electronId) void electron?.forgetDirectory(electronId);
      if (err instanceof DOMException && err.name === 'AbortError') return;
      toast.error(`Couldn't add that folder: ${err instanceof Error ? err.message : 'unknown error'}`);
      return;
    }
  }, [runScan]);

  const removeFolder = useCallback(async (folderId: string) => {
    await dbDelete('folders', folderId);
    const all = tracksRef.current;
    const removedTrackIds = all.filter((t) => t.folderId === folderId).map((t) => t.id);
    await dbWriteBatch('tracks', [], removedTrackIds);
    await dbWriteBatch('analysis', [], removedTrackIds);
    await dbWriteBatch('waveforms', [], removedTrackIds);
    const folderPlaylists = playlistsRef.current.filter((playlist) => playlist.folderId === folderId);
    await dbWriteBatch('playlists', [], folderPlaylists.map((playlist) => playlist.id));
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    const nextTracks = all.filter((track) => track.folderId !== folderId);
    tracksRef.current = nextTracks;
    setTracks(nextTracks);
    const nextPlaylists = playlistsRef.current.filter((playlist) => playlist.folderId !== folderId);
    playlistsRef.current = nextPlaylists;
    setPlaylists(nextPlaylists);
    const folder = foldersRef.current.find((item) => item.id === folderId);
    if (folder && 'electronId' in folder) void electron?.forgetDirectory(folder.electronId);
  }, []);

  const rescanFolder = useCallback(
    async (folderId: string) => {
      const folder = foldersRef.current.find((f) => f.id === folderId);
      if (!folder) return;
      if (!(await hasReadPermission(folder)) && !(await requestReadPermission(folder))) {
        return;
      }
      await runScan(folder);
    },
    [runScan]
  );

  const scanNewFiles = useCallback(
    async (folderId: string) => {
      const folder = foldersRef.current.find((f) => f.id === folderId);
      if (!folder) return;
      if (!(await hasReadPermission(folder)) && !(await requestReadPermission(folder))) {
        return;
      }
      await runScan(folder, 'new');
    },
    [runScan]
  );

  const restoreAccess = useCallback(async () => {
    let allGranted = true;
    for (const folder of foldersRef.current) {
      if (!(await hasReadPermission(folder))) {
        if (!(await requestReadPermission(folder))) allGranted = false;
      }
    }
    setPermissionNeeded(!allGranted);
  }, []);

  const getFile = useCallback(async (track: TrackMeta): Promise<File> => {
    const folder = foldersRef.current.find((f) => f.id === track.folderId);
    if (!folder) throw new Error(`Folder for track ${track.id} was removed`);
    if (!(await hasReadPermission(folder))) {
      setPermissionNeeded(true);
      throw new Error('Folder access needs to be restored');
    }
    return getTrackFile(track, folder);
  }, []);

  return (
    <LibraryContext.Provider
      value={{
        folders,
        tracks: visibleTracks,
        playlists,
        initializing,
        scanning,
        scanReport,
        permissionNeeded,
        supported,
        addFolder,
        removeFolder,
        rescanFolder,
        scanNewFiles,
        stopScan,
        dismissScanReport,
        restoreAccess,
        getFile
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
