import { useSettings } from '../../context/settings_context';

export function LyricsSettings({ show_heading }: { show_heading: boolean }) {
  const { settings, update } = useSettings();

  return (
    <>
      {show_heading && <h2 className="xe_settings__category-heading">Lyrics settings</h2>}
      <section className="xe_settings__section">
        <h2>Lyrics source</h2>
        <label className="xe_settings__radio">
          <input
            type="radio"
            name="lyrics-source"
            checked={settings.lyricsSource === 'lrclib'}
            onChange={() => update({ lyricsSource: 'lrclib' })}
          />
          <span>
            <strong>LRCLIB</strong>: mostly ordinary timed lyrics (wbw too) with a stupendous library <a href="https://lrclib.net" target="_blank">(open)</a>
          </span>
        </label>
        <label className="xe_settings__radio">
          <input
            type="radio"
            name="lyrics-source"
            checked={settings.lyricsSource === 'unison'}
            onChange={() => update({ lyricsSource: 'unison' })}
          />
          <span>
            <strong>Unison</strong>: mostly word-by-word timed lyrics with a smaller library <a href="https://unison.betterlyrics.org" target="_blank">(open)</a>
          </span>
        </label>
      </section>

      <section className="xe_settings__section">
        <h2>Word sync</h2>
        <label className="xe_settings__radio">
          <input
            type="checkbox"
            checked={settings.lyricsAvoidWbw}
            onChange={(e) => update({ lyricsAvoidWbw: e.target.checked })}
          />
          <span>I don't want word-by-word lyrics</span>
        </label>
      </section>

      <section className="xe_settings__section">
        <h2>Fallback</h2>
        <label className="xe_settings__radio">
          <input
            type="checkbox"
            checked={settings.lyricsTryOtherOnNotFound}
            onChange={(e) => update({ lyricsTryOtherOnNotFound: e.target.checked })}
          />
          <span>If one returns not found, try the other</span>
        </label>
      </section>

      <section className="xe_settings__section">
        <h2>Match</h2>
        <label className="xe_settings__radio">
          <input
            type="radio"
            name="lyrics-mode"
            checked={settings.lyricsMode === 'strict'}
            onChange={() => update({ lyricsMode: 'strict' })}
          />
          <span>
            <strong>Strict</strong>: requires artist, title, album, and duration
          </span>
        </label>
        <label className="xe_settings__radio">
          <input
            type="radio"
            name="lyrics-mode"
            checked={settings.lyricsMode === 'lax'}
            onChange={() => update({ lyricsMode: 'lax' })}
          />
          <span>
            <strong>Lax</strong>: searches by title and artist only
          </span>
        </label>
      </section>
    </>
  );
}
