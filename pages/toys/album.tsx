import { useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FloatingInput } from '../../components/floating_input';
import { BackIcon, KeyIcon, PlayIcon } from '../../components/icons';
import { LibraryNote } from '../../components/library_note';
import { Slider } from '../../components/slider';
import { Spinner } from '../../components/spinner';
import { useLibrary } from '../../context/library_context';
import { page_header_ref } from '../../hooks/page_header';
import { usePageTitle } from '../../hooks/page_title';
import { getAlbumArt } from '../../management/covers';
import { jumble } from '../../queue/shuffle';
import { groupAlbums, type AlbumGroup } from '../../utils/groups';
import { matches_guess } from '../../utils/guess_match';
import { toast } from '../../utils/toast';

const MIN_ROUNDS = 2;
const MAX_ROUNDS = 100;
const DEFAULT_ROUNDS = 10;
const BLUR_LEVELS = 10;
const LEVEL_POINTS = 10;

type AlbumStage = 'setup' | 'loading' | 'guessing' | 'revealed' | 'finished';

export function GuessAlbumPage() {
  const { tracks, getFile, permissionNeeded, restoreAccess } = useLibrary();
  const navigate = useNavigate();
  const [stage, set_stage] = useState<AlbumStage>('setup');
  const [rounds, set_rounds] = useState(DEFAULT_ROUNDS);
  const [round, set_round] = useState(0);
  const [cover, set_cover] = useState<{ album: AlbumGroup; url: string } | null>(null);
  const [level, set_level] = useState(BLUR_LEVELS);
  const [answer, set_answer] = useState('');
  const [wrong, set_wrong] = useState('');
  const [score, set_score] = useState(0);
  const [correct, set_correct] = useState(0);
  const pool_ref = useRef<AlbumGroup[]>([]);
  const input_ref = useRef<HTMLInputElement | null>(null);
  const albums = useMemo(
    () => groupAlbums(tracks.filter((track) => track.hasAlbumTag && track.hasCoverArt)),
    [tracks]
  );
  const points = level * LEVEL_POINTS;
  usePageTitle(['Guess the album', 'Toys']);

  const play_round = async (next_round: number) => {
    set_round(next_round);
    set_stage('loading');
    set_level(BLUR_LEVELS);
    set_answer('');
    set_wrong('');
    for (let i = 0; i < albums.length; i++) {
      if (pool_ref.current.length === 0) pool_ref.current = jumble(albums);
      const album = pool_ref.current.pop();
      if (!album) break;
      const url = await getAlbumArt(album.key, album.tracks[0], getFile);
      if (!url) continue;
      set_cover({ album, url });
      set_stage('guessing');
      return;
    }
    set_stage('setup');
    toast.error("Couldn't load any of your album covers");
  };

  const start = () => {
    pool_ref.current = [];
    set_score(0);
    set_correct(0);
    void play_round(1);
  };

  const lower_blur = (guessed: string) => {
    set_wrong(guessed);
    set_answer('');
    set_level(level - 1);
    if (level === 1) set_stage('revealed');
    else input_ref.current?.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!cover || !answer.trim()) return;
    if (!matches_guess('album', answer, cover.album.tracks[0], [])) {
      lower_blur(answer.trim());
      return;
    }
    set_answer('');
    set_score(score + points);
    set_correct(correct + 1);
    set_stage('revealed');
  };

  const advance = () => {
    if (round < rounds) void play_round(round + 1);
    else set_stage('finished');
  };

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <button type="button" className="xe_btn xe_btn--quiet xe_btn--back" onClick={() => navigate('/toys')}>
          <BackIcon size={16} />
          Back
        </button>
        <h1 className="xe_page__title">Guess the album</h1>
        {stage !== 'setup' && stage !== 'finished' && (
          <span className="xe_page__meta">
            Round {round} of {rounds}, {score} points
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
          {stage === 'setup' && (
            <div className="xe_guess">
              <p>
                Welcome to Xebrine's guess the album game! Please pick how many rounds you would like to play. Each round shows you a heavily blurred album
                cover, and you will need to guess the name of the album. Every time you can't, the cover gets a bit clearer, but is worth fewer points. Have fun!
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
              {albums.length === 0 && (
                <p className="xe_settings__hint">Your library seems to contain no tagged albums with covers</p>
              )}
              <div className="xe_settings__actions">
                <button type="button" className="xe_btn xe_btn--accent" onClick={start} disabled={albums.length === 0}>
                  <PlayIcon size={14} />
                  Start
                </button>
              </div>
            </div>
          )}

          {stage === 'loading' && (
            <p className="xe_page__meta" role="status">
              <Spinner size={14} /> Picking an album...
            </p>
          )}

          {cover && (stage === 'guessing' || stage === 'revealed') && (
            <form className="xe_guess" onSubmit={submit}>
              <div
                className="xe_guess__cover"
                style={{ '--cover-blur': stage === 'revealed' ? 0 : level } as CSSProperties}
              >
                <img key={round} src={cover.url} alt="" draggable={false} />
                {stage === 'guessing' && <div className="xe_guess__shield" />}
              </div>
              {stage === 'guessing' ? (
                <>
                  <p className="xe_settings__hint">
                    Blur level {level}, worth {points} points
                  </p>
                  <FloatingInput
                    key="guessing"
                    ref={input_ref}
                    label="Album"
                    value={answer}
                    onChange={(e) => set_answer(e.target.value)}
                    error={wrong ? "No" : undefined}
                    autoComplete="off"
                    autoFocus
                  />
                  <div key="guessing_actions" className="xe_settings__actions">
                    <button type="submit" className="xe_btn xe_btn--accent" disabled={!answer.trim()}>
                      Guess
                    </button>
                    <button type="button" className="xe_btn" onClick={() => lower_blur('')}>
                      No idea
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <FloatingInput
                    key="revealed"
                    label="Album"
                    value={cover.album.album}
                    readOnly
                    hint={points > 0 ? `+${points} points` : 'No points awarded'}
                    error={wrong && points === 0 ? `You guessed "${wrong}"` : undefined}
                  />
                  <FloatingInput key="artist" label="Artist" value={cover.album.artist} readOnly />
                  <div key="revealed_actions" className="xe_settings__actions">
                    <button type="button" className="xe_btn xe_btn--accent" onClick={advance} autoFocus>
                      {round < rounds ? 'Next' : 'Finish'}
                    </button>
                  </div>
                </>
              )}
            </form>
          )}

          {stage === 'finished' && (
            <div className="xe_guess">
              <h2 className="xe_page__title">
                You got {score} out of {rounds * BLUR_LEVELS * LEVEL_POINTS} points!
              </h2>
              <p className="xe_settings__hint">
                You guessed {correct} of {rounds} albums
              </p>
              <div className="xe_settings__actions">
                <button type="button" className="xe_btn xe_btn--accent" onClick={() => set_stage('setup')} autoFocus>
                  Play again
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
