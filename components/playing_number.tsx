import { usePlayer } from '../context/player';
import { useSettings } from '../context/settings_context';
import { NowPlayingIcon, PauseIcon, PlayIcon } from './icons';

export function PlayingNumber({ number }: { number: number }) {
  const { isPlaying } = usePlayer();
  const { settings } = useSettings();

  return (
    <>
      <span className="xe_playing-number__state">
        {!isPlaying ? (
          <PauseIcon size={13} />
        ) : settings.reducedMotion ? (
          <PlayIcon size={13} />
        ) : (
          <NowPlayingIcon />
        )}
      </span>
      <span className="xe_playing-number__number">{number}</span>
    </>
  );
}
