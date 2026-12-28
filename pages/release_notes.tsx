import React from 'react';
import { Link } from 'react-router-dom';

interface Release {
  version: string;
  date: string;
  notes: React.ReactNode[];
}

const RELEASES: Release[] = [
  {
    version: '23',
    date: '2026-12-28',
    notes: [
      <>"Toys" in settings has been renamed to <Link to="/settings/miscellaneous">miscellaneous</Link></>,
      <><Link to="/toys">Added new toys</Link>: <Link to="/toys/mosaic">mosaic</Link> and <Link to="/toys/guess">guess the song</Link></>
    ]
  },
  {
    version: '22',
    date: '2026-12-25',
    notes: [
      <>The page background can now be the page icon, the current cover art, the Xebrine icon, or off in <Link to="/settings/appearance">appearance settings</Link></>,
      'The minimal fullscreen player now has lyrics and queue buttons next to the close button; turn both off to just have the cover art',
      'The top of pages now blurs what scrolls beneath it',
      'Up next and just played in the fullscreen players now animate when changing',
      <>Added lyrics sites to the <Link to="/settings">search engines</Link>: Musixmatch, LRCLIB, Unison, Genius and AZLyrics</>,
      'Hovering over the scrubber now shows the time you would seek to',
      'Covers in grids and lists are now downsampled, which should make scrolling smoother',
      'Redone the header of track lists to look more like the rest of the app'
    ]
  },
  {
    version: '21',
    date: '2026-12-19',
    notes: [
      <>Redesigned <Link to="/settings/appearance">appearance settings</Link>: the player bar controls now come with a live preview of the actual player bar and the toggles/radio buttons were replaced with better, segmented controls</>,
      'The fullscreen player background is now one shared setting for both the maximal and minimal player (and added rotate with duration)',
      <>Added <Link to="/settings">sound effects</Link> for startup, toasts and when the queue finishes, which can be turned off (individual toggle maybe later)</>,
      'The radio portal now swaps the sidebar for radio pages',
      'Context menus now animate closing',
      'Right-click the cover in the player bar to enlarge it',
      'Added "Open cover art" to context menus for tracks',
      <>Added a way to purge the cover art cache in <Link to="/settings/library">library settings</Link></>,
      <>Added a way to reset settings and wipe data in <Link to="/settings/man">settings management</Link></>,
      <>Added "disable transparency effects" to <Link to="/settings/a11y">accessibility</Link></>,
      'The random things on the home page and up next in the side panel now animate when changing',
      'Fully lights out theme reworked',
      'Most toasts now dismiss faster'
    ]
  },
  {
    version: '20',
    date: '2026-11-06',
    notes: [
      <>Completely reworked <Link to="/radio">the radio portal</Link> to look less like a dumb API wrapper and more like a proper radio station searcher and player</>,
      'Reworked the LRCLIB search modal to be more friendly and less confusing; with the ability to omit unsynced entries and sort by closest timestamps',
      'Redone the styles for toasts to look more like the rest of the app (old design, finally caught up)',
      'Lyrics can now be colored by the accent color, and instrumental lines over 20 seconds now become three gradually filling dots'
    ]
  },
  {
    version: '19',
    date: '2026-10-19',
    notes: [
      <>Added <Link to="/playlist">playlists</Link>, which supports M3U, M3U8 and PLS and automatically searches during scans</>,
      'The page key navigation now shows a cursor and has a delay before switching page for performance',
      'The minimal fullscreen cover art now centers if: offline, no lyrics found, lyrics failed, instrumental.',
      <>Added <Link to="/settings/kill">kill switches</Link></>
    ]
  },
  {
    version: '18',
    date: '2026-10-11',
    notes: [
      'Redesigned both the maximal and minimal fullscreen player',
      'Context menu work: a better search option, more context menus around the place, and keyboard navigation.'
    ],
  },
  {
    version: '17',
    date: '2026-10-05',
    notes: [
      'Added "Last.fm amenities" which will show trending tracks and your top tracks on the home page',
      'Added the ability to love/unlove tracks on Last.fm from the player bar',
      'Sections in the home page can now be reordered, removed, and added in the settings page or quickly by double-clicking the section header'
    ]
  },
  {
    version: '16',
    date: '2026-09-29',
    notes: [
      'Added a new type of fullscreen player, minimal, inspired by TIDAL',
      'LRCLIB requests will now retry up to 5 times after 2 seconds if a request fails',
      'Side panel is now unmounted instead of hidden when not used',
      'The auto mix drawer now shows in more adaptive places: in fullscreen, it shows aside just played, or in the side panel, in lyrics, below up next',
      'Selecting a track from search results no longer enqueues the entire list of results',
      'QOL work to the Electron wrapper; scanning is done by the wrapper',
      'Lyrics in maximal fullscreen player have been enlarged',
    ]
  },
  {
    version: '15',
    date: '2026-09-24',
    notes: [
      'Reworked the sleep timer to accept many more times or circumstances'
    ]
  },
  {
    version: '14',
    date: '2026-09-09',
    notes: [
      <>Added <Link to="/radio">a radio portal</Link> powered by <a href="https://www.radio-browser.info/" target="_blank">Radio Browser</a></>
    ]
  },
  {
    version: '13',
    date: '2026-09-04',
    notes: [
      'Added a new side panel which can show either lyrics or the queue',
      'Items in the player bar are now collapsed into a flyout if your screen is too small'
    ]
  },
  {
    version: '12',
    date: '2026-08-27',
    notes: [
      'The favicon now updates with the accent color',
      'The fullscreen player has been reworked: instead of two cards (lyrics, just played + up next) that has been merged into one large card, and the album cover now has the same 3D rotate on hover effect'
    ]
  },
  {
    version: '11',
    date: '2026-08-22',
    notes: [
      <>The Search LRCLIB button on <Link to="/lyrics">lyrics</Link> has been completely redone: instead of simply resending a query, it opens a suite to search LRCLIB</>,
      'The album detail page cover art modal has been improved with action buttons and a 3D rotate on hover',
      'The font has been changed to Inter and will be timely smoothened out'
    ]
  },
  {
    version: '10',
    date: '2026-08-13',
    notes: [
      <>
        Added a setup wizard instead of a bland modal for first run{' '}
        <Link to="/i/flow/setup" onClick={() => localStorage.removeItem('hai')}>
          (trigger)
        </Link>
      </>,
      <>New settings category: <Link to="/settings/appearance">appearance</Link></>,
      <>The player bar can <Link to="/settings/appearance">now be customized</Link> by making it compact,
        where the slider goes, and whether its hoisted to the top or bottom of your screen</>,
      'Lyric files can now be dropped into the lyrics page to apply them',
      'Artists, albums, and library now can be sorted by ascending/descending',
      'Toasts have been improved: they are now color-coded per type, and have a countdown bar to dismissal'
    ],
  },
  {
    version: '9',
    date: '2026-08-08',
    notes: [
      <>Added a <Link to="/remote">remote control functionality</Link></>,
      'All icons have been changed to Material Design icons, which look a lot in line with the font being Google Sans Flex...',
      <>Added an <Link to="/settings/playback">auto play functionality</Link> which is pretty self-explanatory. Quick toggle in the player bar</>
    ]
  },
  {
    version: '8',
    date: '2026-08-03',
    notes: [
      <>Added <Link to="/lastfm">Last.fm scrobbling!!!!!!!!!11111111111</Link> You can connect your account,
        manage how hard it should look for scrobble targets,
        and it even has an offline queue to bulk-scrobble previous offline listens,
        Still a lot to do, but give it a spin!</>,
      'The player bar can now be collapsed with an arrow on the top in the middle',
      'Made the fullscreen player more beautiful; especially in tandem with folding the player bar away',
      <>Added a <Link to="/settings">"Prevent exit"</Link> toggle</>,
      <><Link to="/settings/playback">The equalizer</Link> now has an intensity and preamp slider so it should now be listenable</>,
      <>Added a new <Link to="/search">Search</Link> page which, instead of a simple keyword filter,
        has a user-friendly advanced algorithmical to feel almost as natural as Spotify
        search (no idea how they do searching). No - it is not replacing every search bar; on the other pages, it is still a simple filter search, and it will remain that way.</>
    ]
  },
  {
    version: '7',
    date: '2026-07-30',
    notes: [
      'Added a Deep search to the library page, to search for songs based on one or more metadata objects',
      'Almost every page has a context menu now',
      'You can now use context menus in the one right-click drag, releasing on your target performs it'
    ]
  },
  {
    version: '6',
    date: '2026-07-22',
    notes: [
      <>Added <Link to="/">home page</Link> and a sleep timer</>
    ]
  },
  {
    version: '5',
    date: '2026-07-16',
    notes: [
      'The BPM analysis engine has been completely reworked with a bespoke engine and the auto mix should feel (or sound) better',
      'Scanning folders is now done through a worker pool sized to CPU core count, so scanning speed should be tenfold',
      'When scanning, a small card now grows out of the player bar with progress',
      'Ported (most) themes from Voxity',
      'Fullscreen player overhauled to look less awkward'
    ]
  },
  {
    version: '4',
    date: '2026-07-14',
    notes: [
      <><Link to="/settings/a11y">The TTS engine can now be instructed how to pronounce artists</Link></>,
      <><Link to="/settings/man">Settings can be exported and imported and shared</Link></>,
      <><Link to="/lyrics/share">Added a lyrics sharer</Link>, which is a Spotify-inspired lyrics screenshotter</>,
      'Added a welcome modal'
    ]
  },
  {
    version: '3a',
    date: '2026-07-12',
    notes: [
      <>Made the <Link to="/settings/library">library settings</Link> look better</>,
      'The artists and albums search bar now has a little magnifying glass like library',
      'Added a search bar to the queue page to filter through enqueued tracks',
      'The context menu actions are now split up into categories: "enqueue track", "copy metadata" and "navigation"',
      'You can now right-click the scrubber to open a precise input modal'
    ]
  },
  {
    version: '3',
    date: '2026-07-10',
    notes: [
      'Added a visualizer to the now playing bar',
      'Added a new settings category: Accessibility, with reduced motion and announce song changes',
      'The logo in the about page can spin if you click it',
      'Polished the Acknowledgements section in the about page',
      'The about page and settings pages\' sections now update the path (i.e., /settings/playback)',
      'Added a new settings category: Toys',
      'Tags can now have an Explicit tag',
      'Added new animations, most notably to the fullscreen viewer; it slides up and down now',
      'Added a modal component',
      'Adjusted the responsiveness of the app, it should be more mobile-friendly',
      'Added a new setting to change what clicking on the fields in the player bar does: copy or open, and the opposite can be performed by right-clicking',

    ]
  },
  {
    version: '2',
    date: '2026-07-05',
    notes: [
      'Added an Automix feature, an about page, and a settings page',
      'LRCLIB is now configurable to lax or strict querying',
      'Cover art now supplies an ambient and accent color'
    ]
  },
  {
    version: '1',
    date: '2026-07-02',
    notes: [
      'First release',
      'Added a fullscreen viewer, timed lyrics, and the artists / albums pages'
    ]
  },
  {
    version: '0',
    date: '2026-06-03',
    notes: [
      '🐵🔧'
    ]
  }
];

export const LATEST_VERSION = RELEASES[0].version;

export function AboutReleaseNotes() {
  return (
    <>
      <p className="xe_about__text">
        Welcome to the Release notes for Xebrine! Please note, that these are not exhaustive, and only
        covering major/some minor updates. In other words, I may make an update without listing it in this
        document.
      </p>
      {RELEASES.map((release) => (
        <section key={release.version} className="xe_about__release">
          <h3 className="xe_about__heading">
            Version {release.version} <span className="xe_about__version">{release.date}</span>
          </h3>
          <ul className="xe_about__list">
            {release.notes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
