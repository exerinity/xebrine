const SOUND_URLS = {
  hello: '/app/sfx/hello.ogg',
  info: '/app/sfx/info.ogg',
  error: '/app/sfx/error.ogg',
  finished: '/app/sfx/finished.ogg'
};

const REPEAT_GUARD_MS = 120;

let enabled = false;
const last_played = {};
const active = {};

export function set_sound_effects_enabled(value) {
  enabled = value === true;
}

export function play_sound(name) {
  if (!enabled) return;
  const url = SOUND_URLS[name];
  if (!url) return;
  const now = performance.now();
  if (now - (last_played[name] ?? -Infinity) < REPEAT_GUARD_MS) return;
  last_played[name] = now;
  const audio = new Audio(url);
  active[name] = audio;
  audio.addEventListener('ended', () => {
    if (active[name] === audio) delete active[name];
  });
  audio.play().catch(() => {
    if (active[name] === audio) delete active[name];
  });
}

export function stop_sound(name) {
  const audio = active[name];
  if (!audio) return;
  delete active[name];
  audio.pause();
}
