const API_HOST_MAP: Record<string, string> = {
  'remote.xebrine.com': 'https://xebrine.com',
  'remote.xebrine.exerinity.com': 'https://xebrine.exerinity.com'
};

export function apiOrigin(): string {
  const fromEnv = import.meta.env.VITE_API_ORIGIN;
  if (typeof fromEnv === 'string' && fromEnv.trim()) {
    return fromEnv.trim().replace(/\/$/, '');
  }
  const mapped = API_HOST_MAP[window.location.hostname];
  if (mapped) return mapped;
  return window.location.origin;
}

export function remoteJoinUrl(pin: string): string {
  const base = new URL(apiOrigin());
  const protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ pin });
  return `${protocol}//${base.host}/i/services/remote/join?${params}`;
}