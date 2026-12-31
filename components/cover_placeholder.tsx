import { useState } from 'react';
import { LogoIcon } from './icons';
import { Spinner } from './spinner';

interface CoverPlaceholderProps {
  loading: boolean;
  size: number;
  icon?: typeof LogoIcon;
}

export function CoverPlaceholder({ loading, size, icon: Icon = LogoIcon }: CoverPlaceholderProps) {
  if (!loading) return <Icon size={size} />;
  return (
    <span style={{ display: 'contents' }} aria-hidden="true">
      <Spinner size={Math.max(14, size / 2)} />
    </span>
  );
}

interface RemoteCoverProps {
  src: string;
  size: number;
  icon?: typeof LogoIcon;
}

export function RemoteCover({ src, size, icon }: RemoteCoverProps) {
  const [status, set_status] = useState<'loading' | 'loaded' | 'failed'>('loading');
  return (
    <>
      {status !== 'loaded' && <CoverPlaceholder loading={status === 'loading'} size={size} icon={icon} />}
      {status !== 'failed' && (
        <img
          src={src}
          alt=""
          loading="lazy"
          style={status === 'loading' ? { position: 'absolute', width: 1, height: 1, opacity: 0 } : undefined}
          onLoad={() => set_status('loaded')}
          onError={() => set_status('failed')}
        />
      )}
    </>
  );
}
