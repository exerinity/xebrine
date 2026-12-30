import { useNavigate, useParams } from 'react-router-dom';
import { BackIcon, ChevronRightIcon, ExternalLinkIcon, LogoIcon } from '../components/icons';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';
import { ABOUT_SECTIONS, aboutSectionPath, type AboutSectionId } from './about_sections';
import { AboutInfo } from './about/info';
import { AboutStats } from './about/stats';
import { AboutRichStats } from './about/rich';
import { AboutThanks } from './about/thanks';
import { AboutHotkeys } from './about/hotkeys';
import { AboutInstall } from './about/install';
import { AboutReleaseNotes } from './release_notes';

export function AboutPage() {
  const navigate = useNavigate();
  const { section: section_param } = useParams<{ section: string }>();
  const active = (ABOUT_SECTIONS.find((item) => item.id === section_param)?.id ??
    ABOUT_SECTIONS[0].id) as AboutSectionId;
  const section = ABOUT_SECTIONS.find((item) => item.id === active) ?? ABOUT_SECTIONS[0];
  usePageTitle('About');

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <button type="button" className="xe_btn xe_btn--quiet xe_btn--back" onClick={() => navigate(-1)}>
          <BackIcon size={16} />
          Back
        </button>
        <h1 className="xe_page__title">About</h1>
      </div>

      <div className="xe_split">
        <nav className="xe_split__nav" aria-label="About sections">
          {ABOUT_SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`xe_split__item${item.id === active ? ' xe_split__item--active' : ''}`}
              aria-current={item.id === active}
              onClick={() => navigate(aboutSectionPath(item.id))}
            >
              <span className="xe_split__item__lead">
                <item.icon size={20} />
                <span>{item.label}</span>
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

        <div className="xe_split__detail xe_page__scroll">
          <header className="xe_split__head">
            <h2 className="xe_split__title">{section.label}</h2>
          </header>
          <div className="xe_about">
            {active === 'info' && <AboutInfo />}
            {active === 'stats' && <AboutStats />}
            {active === 'rich' && <AboutRichStats />}
            {active === 'thanks' && <AboutThanks />}
            {active === 'hotkeys' && <AboutHotkeys />}
            {active === 'install' && <AboutInstall />}
            {active === 'release_notes' && <AboutReleaseNotes />}
          </div>
        </div>
      </div>
    </div>
  );
}
