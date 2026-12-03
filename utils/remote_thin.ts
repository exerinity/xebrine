const THIN_REMOTE_ORIGIN: Record<string, string> = {
  'xebrine.com': 'https://remote.xebrine.com',
  'xebrine.exerinity.com': 'https://remote.xebrine.exerinity.com'
};

export function remoteThinBase(): string {
  const mapped = THIN_REMOTE_ORIGIN[window.location.hostname];
  if (mapped) return mapped;
  const fromEnv = import.meta.env.VITE_REMOTE_THIN_ORIGIN;
  if (typeof fromEnv === 'string' && fromEnv.trim()) {
    return fromEnv.trim().replace(/\/$/, '');
  }
  if (import.meta.env.DEV) return 'http://127.0.0.1:5174';
  return 'https://remote.xebrine.com';
}

export function connectUrl(pin: string): string {
  return `${remoteThinBase()}/?connect=${encodeURIComponent(pin)}`;
}