import { useEffect } from 'react';
import { usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import { set_sound_effects_enabled, stop_sound } from '../utils/sound_effects';

export function useSoundEffects() {
  const { settings } = useSettings();
  const { isPlaying } = usePlayer();

  useEffect(() => {
    set_sound_effects_enabled(settings.soundEffects);
  }, [settings.soundEffects]);

  useEffect(() => {
    if (isPlaying) stop_sound('hello');
  }, [isPlaying]);
}
