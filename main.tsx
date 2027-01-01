import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app';
import { installButtonRipples } from './utils/button_ripple';
import './utils/pwa_install';
import { play_sound } from './utils/sound_effects';
import './stylesheet/index.css';

document.addEventListener('dragstart', (event) => {
  if (event.target instanceof HTMLImageElement) event.preventDefault();
});

const removeButtonRipples = installButtonRipples();
if (import.meta.hot) import.meta.hot.dispose(removeButtonRipples);

createRoot(document.getElementById('react-root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);

function revealApp() {
  document.documentElement.classList.add('xebrine_initialized');
  const splash = document.getElementById('xebrine_splash');
  if (splash) {
    let cleared = false;
    const remove = () => {
      if (cleared) return;
      cleared = true;
      splash.remove();
      play_sound('hello');
    };
    splash.addEventListener('transitionend', remove, { once: true });
    window.setTimeout(remove, 900);
  }
}

requestAnimationFrame(() => requestAnimationFrame(revealApp));
