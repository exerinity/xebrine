import { ScrobblingSettings } from '../components/scrobbling_settings';
import { LastfmWordmark } from '../components/icons';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';

export function LastfmPage() {
  usePageTitle('Last.fm');

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <h1 className="xe_page__title xe_page__title--wordmark" aria-label="Last.fm scrobbling">
          <LastfmWordmark height={22} />
        </h1>
      </div>

      <div className="xe_page__scroll">
        <ScrobblingSettings />
      </div>
    </div>
  );
}
