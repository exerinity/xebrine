import { useRef } from 'react';
import { LogoIcon } from '../../components/icons';
import { useSettings } from '../../context/settings_context';
import { useCoverDeformation } from '../../hooks/cover_deformation';
import { electronVersion, isElectron } from '../../utils/electron';
import { LATEST_VERSION } from '../release_notes';
import { Link } from 'react-router-dom';

export function AboutInfo() {
  const { settings } = useSettings();
  const logo_ref = useRef<HTMLSpanElement>(null);
  const logo_handlers = useCoverDeformation(logo_ref, settings.reducedMotion);

  return (
    <>
      <div className="xe_about__hero">
        <span
          ref={logo_ref}
          className="xe_about__logo"
          title="Drag to deform"
          aria-hidden="true"
          {...logo_handlers}
        >
          <LogoIcon size={60} />
        </span>
        <div>
          <h2 className="xe_about__name">Xebrine v{LATEST_VERSION}</h2>
          {isElectron && (
            <p className="xe_about__version">
              ...running Xebrine Electron (electron v{electronVersion()})
            </p>
          )}
        </div>
      </div>

      <p className="xe_about__lead">
        <strong>Xebrine</strong> ("zeh-brine") is a highly customizable power-user desktop-focused
        PWA music and radio player designed for larger music collections and long listening sessions. Made with React by <a href="https://exerinity.com" target="_blank">exerinity</a>.
      </p>

      <p className="xe_about__lead">
        Xebrine can work entirely in the browser on Android and desktop with Chromium browsers and is also available in Electron on Windows & Linux, <Link to="/about/install">check here for more info</Link>...
      </p>
    </>
  );
}
