/** @typedef {'play' | 'pause' | 'playpause' | 'stop' | 'next' | 'previous' | 'seek' | 'volume' | 'shuffle' | 'loop'} ElectronControl */

/** @typedef {'None' | 'Track' | 'Playlist'} ElectronLoop */

/** @typedef {'playing' | 'paused' | 'stopped'} ElectronStatus */

/**
 * @typedef {Object} ElectronFolder
 * @property {string} id
 * @property {string} name
 */

/**
 * @typedef {Object} ElectronDirectoryEntry
 * @property {string} name
 * @property {'file' | 'directory'} kind
 * @property {number} size
 */

/**
 * @typedef {Object} ElectronFile
 * @property {ArrayBuffer} data
 * @property {number} lastModified
 */

/**
 * @typedef {Object} ElectronPlaybackState
 * @property {string | null} trackId
 * @property {string} title
 * @property {string} artist
 * @property {string} album
 * @property {ElectronStatus} status
 * @property {number} durationSeconds
 * @property {number} currentSeconds
 * @property {number} volume
 * @property {boolean} shuffle
 * @property {ElectronLoop} loop
 * @property {boolean} canGoNext
 * @property {boolean} canGoPrevious
 */

/**
 * @typedef {Object} ElectronBridge
 * @property {number | undefined} [apiVersion]
 * @property {string} platform
 * @property {{ electron: string, chrome: string }} versions
 * @property {() => Promise<ElectronFolder | null>} pickDirectory
 * @property {(folderId: string, path: string[]) => Promise<ElectronDirectoryEntry[]>} listDirectory
 * @property {(folderId: string, path: string[]) => Promise<ElectronFile>} readFile
 * @property {(folderId: string) => Promise<boolean>} hasDirectory
 * @property {(folderId: string) => Promise<void>} forgetDirectory
 * @property {(request: import('../management/library').ElectronScanRequest) => Promise<import('../management/library').ScanResult>} [scanFolder]
 * @property {(requestId: string) => Promise<void>} [cancelScan]
 * @property {(requestId: string, handler: (progress: import('../management/library').ScanProgressUpdate) => void) => () => void} [onScanProgress]
 * @property {(state: ElectronPlaybackState) => void} updateState
 * @property {(trackId: string | null, dataUrl: string | null) => void} setArtwork
 * @property {(dataUrl: string) => void} [setTrayIcon]
 * @property {(handler: (control: ElectronControl, payload?: number | boolean | string) => void) => void} onControl
 * @property {() => void} offControl
 */

function resolveBridge() {
  if (typeof window === 'undefined') return null;
  const flagged = new URLSearchParams(window.location.search).get('electron') === 'true';
  if (flagged) window.sessionStorage.setItem('xebrine-electron', 'true');
  if (!flagged && window.sessionStorage.getItem('xebrine-electron') !== 'true') return null;
  const bridge = window.xebrineShell;
  return bridge && typeof bridge.updateState === 'function'
    ? bridge : null;
}

/** @type {ElectronBridge | null} */
export const electron = resolveBridge();

export const isElectron = electron !== null;

export function electronVersion() {
  return electron?.versions.electron ?? null;
}
