import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FloatingInput } from '../../components/floating_input';
import { BackIcon, KeyIcon, PlayIcon, RefreshIcon } from '../../components/icons';
import { LibraryNote } from '../../components/library_note';
import { Modal } from '../../components/modal';
import { Slider } from '../../components/slider';
import { useLibrary } from '../../context/library_context';
import { REMOTE_LOCK_MESSAGE, usePlayer } from '../../context/player';
import { page_header_ref } from '../../hooks/page_header';
import { usePageTitle } from '../../hooks/page_title';
import { jumble } from '../../queue/shuffle';
import type { TrackMeta } from '../../types';
import { formatDurationShort } from '../../utils/format';
import { matches_guess, type GuessField } from '../../utils/guess_match';
import { toast } from '../../utils/toast';

const DIFFICULTIES = [
  { label: 'Easy', seconds: 12, multiplier: 1 },
  { label: 'Medium', seconds: 8, multiplier: 1.2 },
  { label: 'Hard', seconds: 4, multiplier: 2 },
  { label: 'Extreme', seconds: 1.5, multiplier: 5 }
];
const FIELDS: Array<{ id: GuessField; label: string }> = [
  { id: 'title', label: 'Title' },
  { id: 'artist', label: 'Artist' },
  { id: 'album', label: 'Album' }
];
const MIN_ROUNDS = 2;
const MAX_ROUNDS = 100;
const DEFAULT_ROUNDS = 10;
const BASE_POINTS = 10;
const OPEN_ATTEMPTS = 5;

type GuessStage = 'setup' | 'listening' | 'guessing' | 'revealed' | 'finished';

export function GuessPage() {
  const { tracks, permissionNeeded, restoreAccess } = useLibrary();
  const {
    queue,
    radio_station,
    guess,
    remoteLocked,
    playNow,
    play_guess_clip,
    replay_guess_clip,
    reveal_guess,
    end_guess,
    stop_and_clear
  } = usePlayer();
  const navigate = useNavigate();
  const [stage, set_stage] = useState<GuessStage>('setup');
  const [difficulty, set_difficulty] = useState(DIFFICULTIES[0]);
  const [rounds, set_rounds] = useState(DEFAULT_ROUNDS);
  const [round, set_round] = useState(0);
  const [track, set_track] = useState<TrackMeta | null>(null);
  const [answer, set_answer] = useState('');
  const [solved, set_solved] = useState(0);
  const [correct, set_correct] = useState(0);
  const [round_time, set_round_time] = useState(0);
  const [total_time, set_total_time] = useState(0);
  const [quickest, set_quickest] = useState<{ track: TrackMeta; time: number } | null>(null);
  const pool_ref = useRef<TrackMeta[]>([]);
  const input_ref = useRef<HTMLInputElement | null>(null);
  const guess_start_ref = useRef(0);
  const playable = useMemo(
    () =>
      tracks.filter(
        (item) =>
          item.hasTitleTag && item.hasArtistTag && item.hasAlbumTag && item.duration > difficulty.seconds
      ),
    [tracks, difficulty]
  );
  const points = BASE_POINTS * difficulty.multiplier;
  const confirming = stage === 'setup' && (queue.length > 0 || !!radio_station);
  const leave = () => navigate('/toys');
  usePageTitle(['Guess the song', 'Toys']);

  useEffect(() => end_guess, [end_guess]);

  useEffect(() => {
    if (!guess && stage !== 'finished') set_stage('setup');
  }, [guess]);

  const play_round = async (next_round: number) => {
    set_round(next_round);
    set_stage('listening');
    set_answer('');
    set_solved(0);
    for (let i = 0; i < OPEN_ATTEMPTS; i++) {
      if (pool_ref.current.length === 0) pool_ref.current = jumble(playable);
      const picked = pool_ref.current.pop();
      if (!picked) break;
      try {
        if (await play_guess_clip(picked, difficulty.seconds)) {
          guess_start_ref.current = performance.now();
          set_track(picked);
          set_stage('guessing');
        }
        return;
      } catch {
        continue;
      }
    }
    end_guess();
    set_stage('setup');
    toast.error("Couldn't open any of your songs");
  };

  const start = () => {
    pool_ref.current = [];
    set_correct(0);
    set_total_time(0);
    set_quickest(null);
    void play_round(1);
  };

  const time_spent = () => (performance.now() - guess_start_ref.current) / 1000;

  const finish_round = () => {
    const seconds = Math.round(time_spent());
    set_round_time(seconds);
    set_total_time(total_time + seconds);
    set_stage('revealed');
  };

  const reveal = () => {
    if (!track) return;
    reveal_guess({ title: track.title, artist: track.artist, album: track.album });
    finish_round();
  };

  const hear_again = () => {
    replay_guess_clip();
    input_ref.current?.focus();
  };

  const give_up = () => {
    set_answer('');
    reveal();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!track || !answer.trim()) return;
    const { id } = FIELDS[solved];
    if (!matches_guess(id, answer, track, tracks)) {
      reveal();
      return;
    }
    const time = time_spent();
    if (id === 'title' && (!quickest || time < quickest.time)) set_quickest({ track, time });
    reveal_guess({ [id]: track[id] });
    set_answer('');
    set_solved(solved + 1);
    set_correct(correct + 1);
    if (solved + 1 === FIELDS.length) finish_round();
  };

  const advance = () => {
    if (round < rounds) {
      void play_round(round + 1);
      return;
    }
    end_guess();
    set_stage('finished');
    if (quickest) playNow([quickest.track], 0);
  };

  const play_again = () => {
    stop_and_clear();
    set_stage('setup');
  };

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <button type="button" className="xe_btn xe_btn--quiet xe_btn--back" onClick={leave}>
          <BackIcon size={16} />
          Back
        </button>
        <h1 className="xe_page__title">Guess the song</h1>
        {stage !== 'setup' && stage !== 'finished' && (
          <span className="xe_page__meta">
            Round {round} of {rounds}, {correct * points} points
          </span>
        )}
      </div>

      {permissionNeeded && stage === 'setup' && (
        <div className="xe_banner">
          <span>Xebrine needs permission to read your music folders again. If you can, click "Allow on every visit"</span>
          <button type="button" className="xe_btn xe_btn--accent" onClick={() => void restoreAccess()}>
            <KeyIcon size={14} />
            Restore access
          </button>
        </div>
      )}

      {tracks.length === 0 ? (
        <LibraryNote>Your library is empty! Import some songs first</LibraryNote>
      ) : (
        <div className="xe_page__scroll">
          {stage === 'setup' && !confirming && (
            <div className="xe_guess">
              <p>
                Welcome to Xebrine's guess the song game! Please pick a difficulty and how many rounds you would like to play. Once selected, you will need to
                guess the song by the title, and for more points, artist and album. Higher difficulties play less of a song, but give you more points. Have fun!
              </p>
              <div className="xe_settings__chip-row xe_settings__chip-row--inline">
                {DIFFICULTIES.map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    className={`xe_settings__chip${option === difficulty ? ' xe_settings__chip--active' : ''}`}
                    aria-pressed={option === difficulty}
                    onClick={() => set_difficulty(option)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="xe_settings__hint">
                {difficulty.seconds} seconds per song, {difficulty.multiplier}x points
              </p>
              <div className="xe_settings__slider-row">
                <Slider
                  value={rounds}
                  min={MIN_ROUNDS}
                  max={MAX_ROUNDS}
                  wheelStep={1}
                  resetTo={DEFAULT_ROUNDS}
                  onChange={(v) => set_rounds(Math.round(v))}
                  ariaLabel="Rounds"
                />
                <span className="xe_settings__slider-value xe_settings__slider-value--label">{rounds} rounds</span>
              </div>
              {playable.length === 0 && (
                <p className="xe_settings__hint">Your library seems to contain no tagged songs</p>
              )}
              <div className="xe_settings__actions">
                <button
                  type="button"
                  className="xe_btn xe_btn--accent"
                  onClick={start}
                  title={remoteLocked ? REMOTE_LOCK_MESSAGE : undefined}
                  disabled={remoteLocked || playable.length === 0}
                >
                  <PlayIcon size={14} />
                  Start
                </button>
              </div>
            </div>
          )}

          {stage === 'listening' && (
            <p className="xe_page__meta" role="status">
              {guess?.listening ? 'Playing...' : 'Picking a song...'}
            </p>
          )}

          {track && (stage === 'guessing' || stage === 'revealed') && (
            <form className="xe_guess" onSubmit={submit}>
              {FIELDS.map(({ id, label }, index) => {
                if (stage === 'revealed' || index < solved) {
                  return (
                    <FloatingInput
                      key={id}
                      label={label}
                      value={track[id]}
                      readOnly
                      hint={index < solved ? `+${points} points` : undefined}
                      error={index === solved && answer ? `You guessed "${answer}"` : undefined}
                    />
                  );
                }
                if (index > solved) return null;
                return (
                  <FloatingInput
                    key={id}
                    ref={input_ref}
                    label={label}
                    value={answer}
                    onChange={(e) => set_answer(e.target.value)}
                    autoComplete="off"
                    autoFocus
                  />
                );
              })}
              {stage === 'revealed' && (
                <p className="xe_settings__hint">you spent {formatDurationShort(round_time)} guessing</p>
              )}
              {stage === 'guessing' ? (
                <div key="guessing" className="xe_settings__actions">
                  <button type="submit" className="xe_btn xe_btn--accent" disabled={!answer.trim()}>
                    Guess
                  </button>
                  <button type="button" className="xe_btn" onClick={hear_again}>
                    <RefreshIcon size={14} />
                    Replay
                  </button>
                  <button type="button" className="xe_btn" onClick={give_up}>
                    No idea
                  </button>
                </div>
              ) : (
                <div key="revealed" className="xe_settings__actions">
                  <button type="button" className="xe_btn xe_btn--accent" onClick={advance} autoFocus>
                    {round < rounds ? 'Next' : 'Finish'}
                  </button>
                </div>
              )}
            </form>
          )}

          {stage === 'finished' && (
            <div className="xe_guess">
              <h2 className="xe_page__title">
                You got {correct * points} out of {rounds * FIELDS.length * points} points!
              </h2>
              <p className="xe_settings__hint">
                {correct} of {rounds * FIELDS.length} answers were right, over {rounds} rounds on{' '}
                {difficulty.label.toLowerCase()}
              </p>
              <p className="xe_settings__hint">You spent {formatDurationShort(total_time)} guessing</p>
              {quickest && (
                <p className="xe_settings__hint">
                  You guessed <strong>{quickest.track.title}</strong> the quickest, getting the title in{' '}
                  {formatDurationShort(Math.round(quickest.time))}
                </p>
              )}
              <div className="xe_settings__actions">
                <button type="button" className="xe_btn xe_btn--accent" onClick={play_again} autoFocus={!quickest}>
                  Play again
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {confirming && (
        <Modal title="Guess the song" onClose={leave}>
          <p className="xe_update-modal__text">Starting guess the song will stop and clear your queue, continue?</p>
          <div className="xe_modal__actions">
            <button type="button" className="xe_btn xe_btn--quiet" onClick={leave}>
              Cancel
            </button>
            <button type="button" className="xe_btn xe_btn--accent" onClick={stop_and_clear}>
              Continue
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
