import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { useSettings } from '../context/settings_context';
import { dismissToast, subscribeToasts, type ToastItem, type ToastVariant } from '../utils/toast';
import { CheckIcon, CloseIcon, ErrorIcon, InfoIcon, WarningIcon } from './icons';

const VARIANT_ICON: Record<ToastVariant, (props: { size?: number }) => ReactElement> = {
  success: CheckIcon,
  error: ErrorIcon,
  info: InfoIcon,
  warning: WarningIcon
};

function Toast({ item }: { item: ToastItem }) {
  const Icon = VARIANT_ICON[item.variant];
  const [leaving, setLeaving] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [remaining, setRemaining] = useState(item.duration);
  const [countdownKey, setCountdownKey] = useState(0);
  const timed = Number.isFinite(item.duration) && item.duration > 0;

  useEffect(() => {
    if (!timed || leaving || hovered) return;
    if (remaining <= 0) {
      setLeaving(true);
      return;
    }
    const timer = window.setTimeout(() => setLeaving(true), remaining);
    return () => window.clearTimeout(timer);
  }, [hovered, leaving, remaining, timed]);

  const resetAndPauseDismissTimer = () => {
    if (!timed || leaving) return;
    setRemaining(item.duration);
    setCountdownKey((key) => key + 1);
    setHovered(true);
  };

  return (
    <div
      className={`xe_toast xe_toast--${item.variant}${leaving ? ' xe_toast--leaving' : ''}${
        hovered ? ' xe_toast--paused' : ''
      }`}
      role="status"
      onMouseEnter={resetAndPauseDismissTimer}
      onMouseLeave={() => setHovered(false)}
      onAnimationEnd={() => {
        if (leaving) dismissToast(item.id);
      }}
    >
      <span className="xe_toast__icon" aria-hidden="true">
        <svg className="xe_toast__ring" viewBox="0 0 28 28">
          <circle cx="14" cy="14" r="13" />
          {timed && !leaving && (
            <circle
              key={countdownKey}
              className="xe_toast__ring-fill"
              cx="14"
              cy="14"
              r="13"
              pathLength="100"
              style={{ '--toast-duration': `${item.duration}ms` } as CSSProperties}
            />
          )}
        </svg>
        <Icon size={item.variant === 'warning' ? 15 : 24} />
      </span>
      <span className="xe_toast__message">{item.message}</span>
      <button
        type="button"
        className="xe_toast__close"
        onClick={() => setLeaving(true)}
        title="Dismiss"
        aria-label="Dismiss"
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

export function ToastContainer() {
  const { settings } = useSettings();
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const unsubscribe = subscribeToasts(setItems);
    return () => {
      unsubscribe();
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      className={`xe_toast-stack xe_toast-stack--${settings.toastSide} xe_toast-stack--${settings.toastAlignment}`}
    >
      {items.map((item) => (
        <Toast key={item.id} item={item} />
      ))}
    </div>
  );
}
