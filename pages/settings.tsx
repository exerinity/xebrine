import { useNavigate, useParams } from 'react-router-dom';
import { ChevronRightIcon, ExternalLinkIcon, LogoIcon } from '../components/icons';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';
import {
  SETTINGS_SECTIONS,
  settingsSectionPath,
  type SettingsSectionId
} from './settings_sections';
import { PreferencesSettings } from './settings/preferences';
import { LyricsSettings } from './settings/lyrics';
import { HomeSettings } from './settings/home';
import { AppearanceSettings } from './settings/appearance';
import { LibrarySettings } from './settings/library';
import { PlaybackSettings } from './settings/playback';
import { AccessibilitySettings } from './settings/accessibility';
import { MiscellaneousSettings } from './settings/miscellaneous';
import { KillSwitchesSettings } from './settings/kill_switches';
import { ManageSettings } from './settings/manage_manager';

export function SettingsPage() {
  const navigate = useNavigate();
  const { section: sectionParam } = useParams<{ section: string }>();
  const active =
    sectionParam === 'settings'
      ? 'all'
      : ((SETTINGS_SECTIONS.find((s) => s.id === sectionParam)?.id ?? 'preferences') as SettingsSectionId);
  const section = SETTINGS_SECTIONS.find((s) => s.id === active) ?? SETTINGS_SECTIONS[0];
  usePageTitle('Settings');

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <h1 className="xe_page__title">Settings</h1>
      </div>

      <div className="xe_split">
        <nav className="xe_split__nav" aria-label="Settings sections">
          {SETTINGS_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`xe_split__item${s.id === active ? ' xe_split__item--active' : ''}`}
              aria-current={s.id === active}
              onClick={() => navigate(settingsSectionPath(s.id))}
            >
              <span className="xe_split__item__lead">
                <s.icon size={20} />
                <span>{s.label}</span>
              </span>
              <span className="xe_split__item__chevron" aria-hidden="true">
                <ChevronRightIcon size={16} />
              </span>
            </button>
          ))}
          <a className="xe_split__item" href="https://meta.xebrine.com" target="_blank" rel="noopener noreferrer">
            <span className="xe_split__item__lead">
              <LogoIcon size={20} />
              <span>Meta</span>
            </span>
            <span className="xe_split__item__chevron" aria-hidden="true">
              <ExternalLinkIcon size={16} />
            </span>
          </a>
        </nav>

        <div className="xe_split__detail xe_page__scroll xe_settings">
          <header className="xe_split__head">
            <h2 className="xe_split__title">{section.label}</h2>
          </header>

          {(active === 'all' || active === 'preferences') && <PreferencesSettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'lyrics') && <LyricsSettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'home') && <HomeSettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'appearance') && <AppearanceSettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'library') && <LibrarySettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'playback') && <PlaybackSettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'a11y') && <AccessibilitySettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'miscellaneous') && <MiscellaneousSettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'kill') && <KillSwitchesSettings show_heading={active === 'all'} />}
          {(active === 'all' || active === 'man') && <ManageSettings />}
        </div>
      </div>
    </div>
  );
}
