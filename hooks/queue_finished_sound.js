import { useEffect, useRef } from 'react';
import { usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import { play_sound } from '../utils/sound_effects';


export function useQueueFinishedSound() {
  const { audioRef, queue, position, repeatMode, radio_station, guess, autoMixPhase } = usePlayer();
  const { settings } = useSettings();

  const radio_ref = useRef(radio_station);
  radio_ref.current = radio_station;
  const guess_ref = useRef(guess);
  guess_ref.current = guess;
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const positionRef = useRef(position);
  positionRef.current = position;
  const repeatModeRef = useRef(repeatMode);
  repeatModeRef.current = repeatMode;
  const autoPlayRef = useRef(settings.autoPlay);
  autoPlayRef.current = settings.autoPlay;
  const mixing_ref = useRef(false);
  mixing_ref.current = autoMixPhase === 'mixing';

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      if (radio_ref.current || guess_ref.current || mixing_ref.current) return;
      const hasNext = positionRef.current + 1 < queueRef.current.length;
      const willRepeat = repeatModeRef.current !== 'off';
      if (!hasNext && !willRepeat && !autoPlayRef.current) {
        play_sound('finished');
      }
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [audioRef]);
}
