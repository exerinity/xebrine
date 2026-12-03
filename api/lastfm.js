import { is_online, online_signal } from '../utils/online_status';

const BASE = '/i/services/lastfm';
const trendingCache = new Map();
const topTracksCache = new Map();
const geoTracksCache = new Map();
const trendingRequests = new Map();
const topTracksRequests = new Map();
const geoTracksRequests = new Map();

/**
 * @typedef {import('../utils/scrobble_rules').ScrobblePayload & { timestamp: number }} ScrobbleEntry
 */

/**
 * @typedef {Object} LastfmProfile
 * @property {string} name
 * @property {string} realname
 * @property {string} url
 * @property {string | null} image
 * @property {number} playcount
 * @property {number | null} registered
 * @property {string} country
 */

/**
 * @typedef {Object} RecentTrack
 * @property {string} artist
 * @property {string} track
 * @property {string} album
 * @property {string} url
 * @property {string | null} image
 * @property {boolean} nowPlaying
 * @property {number | null} playedAt
 */

async function request(path, init) {
  if (!is_online()) throw new Error('You are offline');
  const res = await fetch(`${BASE}${path}`, { ...init, signal: online_signal(init?.signal) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error || `Last.fm request failed (${res.status})`), { status: res.status });
  return data;
}

function post(path, body) {
  return request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
}

function cachedChart(cache, requests, key, load) {
  if (cache.has(key)) return Promise.resolve(cache.get(key));

  const pending = requests.get(key);
  if (pending) return pending;

  const request = load()
    .then((tracks) => {
      cache.set(key, tracks);
      return tracks;
    })
    .finally(() => requests.delete(key));
  requests.set(key, request);
  return request;
}

export function connectLastfm() {
  return new Promise((resolve, reject) => {
    if (!is_online()) {
      reject(new Error('Connect to the internet before connecting Last.fm'));
      return;
    }
    const popup = window.open(`${BASE}/auth/start`, 'xebrine-lastfm', 'width=520,height=760');
    if (!popup) {
      reject(new Error('Your browser blocked the Last.fm sign-in window'));
      return;
    }

    let settled = false;
    const finish = () => {
      settled = true;
      window.removeEventListener('message', onMessage);
      window.clearInterval(poll);
    };

    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.source !== 'xebrine-lastfm') return;
      finish();
      if (data.error || !data.username || !data.sessionKey) {
        reject(new Error(data.error || 'Last.fm did not return a session'));
        return;
      }
      resolve({ username: data.username, sessionKey: data.sessionKey });
    };

    window.addEventListener('message', onMessage);
    const poll = window.setInterval(() => {
      if (popup.closed && !settled) {
        finish();
        reject(new Error('The Last.fm sign-in was cancelled'));
      }
    }, 500);
  });
}

export function sendNowPlaying(sessionKey, track) {
  return post('/nowplaying', { sessionKey, track: { ...track, timestamp: 0 } });
}

export function sendScrobbles(sessionKey, scrobbles) {
  return post('/scrobble', { sessionKey, scrobbles });
}

export async function fetchLovedStatus(username, artist, track, signal) {
  const query = new URLSearchParams({ username, artist, track });
  const data = await request(`/love/status?${query}`, { signal });
  return data.loved === true;
}

export function setLovedTrack(sessionKey, artist, track, loved) {
  return post('/love', { sessionKey, artist, track, loved });
}

const IMAGE_SIZE_ORDER = ['mega', 'extralarge', 'large', 'medium', 'small'];

function firstImage(images) {
  if (!Array.isArray(images)) return null;
  for (const size of IMAGE_SIZE_ORDER) {
    const entry = images.find((i) => i.size === size);
    const url = entry?.['#text'];
    if (url) return url;
  }
  return images.find((i) => i['#text'])?.['#text'] || null;
}

function userAvatarImage(images) {
  const url = firstImage(images);
  if (!url || !/\/i\/u\//.test(url)) return url;
  return url.replace(/\/i\/u\/[^/]+\//, '/i/u/avatar/');
}

export async function fetchProfile(username) {
  const data = await request(`/user?username=${encodeURIComponent(username)}`);
  const user = data.user ?? {};
  const registered = user.registered;
  return {
    name: String(user.name ?? username),
    realname: String(user.realname ?? ''),
    url: String(user.url ?? ''),
    image: userAvatarImage(user.image),
    playcount: Number(user.playcount ?? 0),
    registered: registered?.unixtime ? Number(registered.unixtime) : null,
    country: String(user.country ?? '')
  };
}

export async function fetchRecentTracks(username, limit = 25) {
  const data = await request(`/recent?username=${encodeURIComponent(username)}&limit=${limit}`);
  const raw = data.recenttracks?.track;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.map((t) => {
    const attr = t['@attr'];
    const date = t.date;
    const artist = t.artist;
    const album = t.album;
    return {
      artist: String(artist?.['#text'] ?? artist?.name ?? ''),
      track: String(t.name ?? ''),
      album: String(album?.['#text'] ?? ''),
      url: String(t.url ?? ''),
      image: firstImage(t.image),
      nowPlaying: attr?.nowplaying === 'true',
      playedAt: date?.uts ? Number(date.uts) : null
    };
  });
}

export function fetchTrendingTracks(limit) {
  return cachedChart(trendingCache, trendingRequests, limit, async () => {
    const data = await request(`/chart/tracks?limit=${encodeURIComponent(limit)}`);
    const raw = data.tracks?.track;
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return list.map((track, index) => ({
      title: String(track.name ?? ''),
      artist: String(track.artist?.name ?? track.artist?.['#text'] ?? ''),
      image: firstImage(track.image),
      rank: Number(track['@attr']?.rank ?? index + 1)
    })).filter((track) => track.title && track.artist);
  });
}

export function fetchUserTopTracks(username, period) {
  const key = `${username}\u0000${period}`;
  return cachedChart(topTracksCache, topTracksRequests, key, async () => {
    const data = await request(
      `/top/tracks?username=${encodeURIComponent(username)}&period=${encodeURIComponent(period)}`
    );
    const raw = data.toptracks?.track;
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return list.map((track) => ({
      title: String(track.name ?? ''),
      artist: String(track.artist?.name ?? track.artist?.['#text'] ?? ''),
      image: firstImage(track.image),
      playcount: Number(track.playcount ?? 0)
    })).filter((track) => track.title && track.artist);
  });
}

export function fetchGeoTrendingTracks(country, limit) {
  const key = `${country}\u0000${limit}`;
  return cachedChart(geoTracksCache, geoTracksRequests, key, async () => {
    const data = await request(
      `/geo/tracks?country=${encodeURIComponent(country)}&limit=${encodeURIComponent(limit)}`
    );
    const raw = data.tracks?.track;
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return list.map((track, index) => ({
      title: String(track.name ?? ''),
      artist: String(track.artist?.name ?? track.artist?.['#text'] ?? ''),
      image: firstImage(track.image),
      rank: Number(track['@attr']?.rank ?? index + 1)
    })).filter((track) => track.title && track.artist);
  });
}
