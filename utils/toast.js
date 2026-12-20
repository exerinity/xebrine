/** @typedef {'success' | 'error' | 'info' | 'warning'} ToastVariant */

/**
 * @typedef {Object} ToastItem
 * @property {number} id
 * @property {ToastVariant} variant
 * @property {string} message
 * @property {number} duration
 */

import { play_sound } from './sound_effects';

const DEFAULT_DURATION = 7000;
const MIN_SOUND_DURATION = 1000;

let toasts = [];
let nextId = 1;
const listeners = new Set();

function emit() {
  for (const listener of listeners) listener(toasts);
}

function push(variant, message, duration = DEFAULT_DURATION, sound = true) {
  const id = nextId++;
  toasts = [...toasts, { id, variant, message, duration }];
  const brief = duration > 0 && duration < MIN_SOUND_DURATION;
  if (sound && !brief) play_sound(variant === 'error' ? 'error' : 'info');
  emit();
  return id;
}

function dismiss(id) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function subscribeToasts(listener) {
  listeners.add(listener);
  listener(toasts);
  return () => listeners.delete(listener);
}

export function dismissToast(id) {
  dismiss(id);
}

export const toast = {
  success: (message, duration, sound) => push('success', message, duration, sound),
  error: (message, duration, sound) => push('error', message, duration, sound),
  info: (message, duration, sound) => push('info', message, duration, sound),
  warning: (message, duration, sound) => push('warning', message, duration, sound)
};
