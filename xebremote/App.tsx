import { isValidPin, normalizePin } from '../utils/remote_protocol';
import { RemoteControlPanel } from './RemoteControlPanel';

function autoPinFromUrl(): string {
  const invited = normalizePin(new URLSearchParams(window.location.search).get('connect') ?? '');
  return isValidPin(invited) ? invited : '';
}

export function App() {
  return <RemoteControlPanel autoPin={autoPinFromUrl()} />;
}