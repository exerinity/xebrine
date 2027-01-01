import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isElectron } from '../utils/electron';
import { AboutHotkeysIcon, ChevronRightIcon, ExternalLinkIcon, LogoIcon, SettingsIcon } from './icons';
import { Modal } from './modal';

const HELP_LINKS = [
  { path: '/about/hotkeys', label: 'Hotkeys', icon: AboutHotkeysIcon },
  { path: '/settings', label: 'Settings', icon: SettingsIcon }
];

export function HelpModal({ on_navigate }: { on_navigate: () => void }) {
  const [open, set_open] = useState(false);

  useEffect(() => {
    if (!isElectron) return;
    const on_key_down = (event: KeyboardEvent) => {
      if (event.key !== 'F1') return;
      event.preventDefault();
      if (!document.querySelector('[aria-modal="true"]')) set_open(true);
    };
    window.addEventListener('keydown', on_key_down);
    return () => window.removeEventListener('keydown', on_key_down);
  }, []);

  if (!open) return null;

  return (
    <Modal title="Need help?" onClose={() => set_open(false)}>
      <div className="xe_help-modal">
        {HELP_LINKS.map((link) => (
          <Link
            key={link.path}
            className="xe_split__item"
            to={link.path}
            onClick={() => {
              set_open(false);
              on_navigate();
            }}
          >
            <span className="xe_split__item__lead">
              <link.icon size={20} />
              <span>{link.label}</span>
            </span>
            <span className="xe_split__item__chevron" aria-hidden="true">
              <ChevronRightIcon size={16} />
            </span>
          </Link>
        ))}
        <a className="xe_split__item" href="https://meta.xebrine.com" target="_blank" rel="noopener noreferrer">
          <span className="xe_split__item__lead">
            <LogoIcon size={20} />
            <span>meta.xebrine.com</span>
          </span>
          <span className="xe_split__item__chevron" aria-hidden="true">
            <ExternalLinkIcon size={16} />
          </span>
        </a>
      </div>
    </Modal>
  );
}
