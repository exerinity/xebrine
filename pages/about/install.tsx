import { DownloadIcon } from '../../components/icons';
import { isElectron } from '../../utils/electron';
import { use_pwa_install } from '../../utils/pwa_install';

const APPIMAGE = 'https://espresso.exerinity.com/xebr/Xebrine-3.0.0.AppImage';
const RPM64 = 'https://espresso.exerinity.com/xebr/xebrine-desktop-3.0.0.x86_64.rpm';
const DEB64 = 'https://espresso.exerinity.com/xebr/xebrine-desktop_3.0.0_amd64.deb';
const WINDOWS_SHIT = {
  setup: 'https://espresso.exerinity.com/xebr/Xebrine%20Setup%203.0.0.exe',
  port: 'https://espresso.exerinity.com/xebr/Xebrine%203.0.0.exe'
};

export function AboutInstall() {
  const pwa = use_pwa_install();
  return (
    <section className="xe_about__download-section">
      <h3 className="xe_about__heading">Electron wrapper</h3>
      <p className="xe_about__text">
        The Electron wrapper exists to make Xebrine feel and act even more like a desktop player by offering additional amenities that otherwise wouldn't be available from the browser. The wrapper gives Xebrine a lower-level multithreaded filesystem scanner, MPRIS support on Linux (volume control, shuffle & repeat, etc.), and a system tray icon which can be used to control playback. However, it of course comes with the standard Electron tax and will use more RAM. Ultimately, it is not required and up to you on whether you should download it, and if that's a no, you can also install Xebrine as an ordinary PWA at the bottom of this page.
      </p>
      <h3 className="xe_about__heading">Current version: 3.0.0:</h3>
      <p className="xe_about__text">
        Added a system tray control
      </p>
      <h4 className="xe_about__subheading">Linux</h4>
      <div className="xe_about__downloads">
        <div className="xe_about__download-item">
          <span className="xe_about__download-icon">
            <DownloadIcon size={18} />
          </span>
          <div className="xe_about__download-details">
            <strong>AppImage</strong>
          </div>
          <a className="xe_btn xe_btn--accent xe_btn--small" href={APPIMAGE}>
            <DownloadIcon size={14} />
            Download
          </a>
        </div>
        <div className="xe_about__download-item">
          <span className="xe_about__download-icon">
            <DownloadIcon size={18} />
          </span>
          <div className="xe_about__download-details">
            <strong>.rpm (64-bit)</strong>
          </div>
          <a className="xe_btn xe_btn--accent xe_btn--small" href={RPM64}>
            <DownloadIcon size={14} />
            Download
          </a>
        </div>
        <div className="xe_about__download-item">
          <span className="xe_about__download-icon">
            <DownloadIcon size={18} />
          </span>
          <div className="xe_about__download-details">
            <strong>.deb (64-bit)</strong>
          </div>
          <a className="xe_btn xe_btn--accent xe_btn--small" href={DEB64}>
            <DownloadIcon size={14} />
            Download
          </a>
        </div>
      </div>
      <h4 className="xe_about__subheading">Windows</h4>
      <p className="xe_about__text">The Windows versions are experimental and might not work:</p>
      <div className="xe_about__downloads">
        <div className="xe_about__download-item">
          <span className="xe_about__download-icon">
            <DownloadIcon size={18} />
          </span>
          <div className="xe_about__download-details">
            <strong>Portable</strong>
          </div>
          <a className="xe_btn xe_btn--accent xe_btn--small" href={WINDOWS_SHIT.port}>
            <DownloadIcon size={14} />
            Download
          </a>
        </div>
        <div className="xe_about__download-item">
          <span className="xe_about__download-icon">
            <DownloadIcon size={18} />
          </span>
          <div className="xe_about__download-details">
            <strong>Setup</strong>
          </div>
          <a className="xe_btn xe_btn--accent xe_btn--small" href={WINDOWS_SHIT.setup}>
            <DownloadIcon size={14} />
            Download
          </a>
        </div>
      </div>

      <h3 className="xe_about__heading">PWA</h3>
      <p className="xe_about__text">
        Don't want Electron? Install as a PWA instead!
      </p>
      <div className="xe_about__downloads">
        <div className="xe_about__download-item">
          <span className="xe_about__download-icon">
            <DownloadIcon size={18} />
          </span>
          <div className="xe_about__download-details">
            <strong>PWA</strong>
          </div>
          <button
            type="button"
            className="xe_btn xe_btn--accent xe_btn--small"
            disabled={isElectron || pwa.installed || !pwa.available}
            onClick={() => void pwa.prompt()}
          >
            <DownloadIcon size={14} />
            {pwa.installed ? 'Installed' : 'Install'}
          </button>
        </div>
      </div>
      {isElectron ? (
        <p className="xe_about__text">You are running Electron</p>
      ) : !pwa.installed && !pwa.available && (
        <p className="xe_about__text">
          This browser has not (yet) offered an install prompt. Use its install or add to home screen option if it has one
        </p>
      )}
    </section>
  );
}
