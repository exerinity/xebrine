import { useNavigate } from 'react-router-dom';
import { ChevronRightIcon, DiscIcon, GuessIcon, ImageIcon } from '../components/icons';
import { usePageTitle } from '../hooks/page_title';
import { page_header_ref } from '../hooks/page_header';

const TOYS = [
  { path: '/toys/mosaic', label: 'Album cover mosaic', icon: DiscIcon },
  { path: '/toys/guess', label: 'Guess the song', icon: GuessIcon },
  { path: '/toys/album', label: 'Guess the album', icon: ImageIcon }
];

export function ToysPage() {
  const navigate = useNavigate();
  usePageTitle('Toys');

  return (
    <div className="xe_page">
      <div className="xe_page__toolbar" ref={page_header_ref}>
        <h1 className="xe_page__title">Toys</h1>
      </div>

      <div className="xe_page__scroll">
        {TOYS.map((toy) => (
          <button key={toy.path} type="button" className="xe_split__item" onClick={() => navigate(toy.path)}>
            <span className="xe_split__item__lead">
              <toy.icon size={20} />
              <span>{toy.label}</span>
            </span>
            <span className="xe_split__item__chevron" aria-hidden="true">
              <ChevronRightIcon size={16} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
