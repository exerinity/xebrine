import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RemoteHostPanel } from '../components/remote_host';
import { useRemote } from '../context/remote_context';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';
import { isValidPin, normalizePin } from '../utils/remote_protocol';
import { connectUrl, remoteThinBase } from '../utils/remote_thin';
import { ExternalLinkIcon, NoteIcon, QueueIcon } from '../components/icons';

type Role = 'none' | 'playing';

export function RemotePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const remote = useRemote();
  const invited = normalizePin(searchParams.get('connect') ?? '');
  const autoPin = isValidPin(invited) ? invited : '';
  const requestedRole = searchParams.get('role');
  const [role, setRole] = useState<Role>(requestedRole === 'host' ? 'playing' : 'none');
  const hosting = remote.phase === 'live' || remote.phase === 'connecting';
  const active: Role = hosting ? 'playing' : role;
  const thinOrigin = remoteThinBase();
  usePageTitle('Remote');

  useEffect(() => {
    if (isValidPin(autoPin)) {
      window.location.replace(connectUrl(autoPin));
      return;
    }
    if (requestedRole === 'control') {
      window.location.replace(thinOrigin);
    }
  }, [autoPin, requestedRole, thinOrigin]);

  useEffect(() => {
    if (requestedRole === 'host') setRole('playing');
  }, [requestedRole]);

  const leaveRole = () => {
    setRole('none');
    if (searchParams.toString()) setSearchParams({}, { replace: true });
  };

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <h1 className="xe_page__title">Remote</h1>
      </div>

      <div className="xe_page__scroll">
        <div className="xe_remote">
          {active === 'none' && (
            <div className="xe_remote__roles">
              <p className="xe_remote__question">What are you doing with this device?</p>
              <div className="xe_remote__role-grid">
                <button type="button" className="xe_remote__role" onClick={() => setRole('playing')}>
                  <NoteIcon size={26} />
                  <strong>Playing (host)</strong>
                  <span>Get a PIN for other devices to connect</span>
                </button>
                <a className="xe_remote__role xe_remote__role--external" href={thinOrigin} rel="noopener noreferrer">
                  <QueueIcon size={26} />
                  <strong className="xe_remote__role-heading">
                    Controlling
                    <ExternalLinkIcon size={15} />
                  </strong>
                  <span>Open the remote controller</span>
                </a>
              </div>
            </div>
          )}

          {active === 'playing' && <RemoteHostPanel onExit={leaveRole} />}
        </div>
      </div>
    </div>
  );
}