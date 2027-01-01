import { Component, type ReactNode } from 'react';
import { toast } from '../utils/toast';
import { RefreshIcon, WarningIcon } from './icons';

const chunk_errors = new WeakSet<Error>();

window.addEventListener('vite:preloadError', (event) => {
  chunk_errors.add(event.payload);
});

interface ChunkBoundaryProps {
  children?: ReactNode;
  fallback?: ReactNode;
  reset_key?: unknown;
  on_fail?(): void;
}

interface ChunkBoundaryState {
  error: Error | null;
}

export class ChunkBoundary extends Component<ChunkBoundaryProps, ChunkBoundaryState> {
  state: ChunkBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ChunkBoundaryState {
    return { error };
  }

  componentDidCatch() {
    if (!this.props.fallback) toast.error("Couldn't load that part of Xebrine - reload to try again");
    this.props.on_fail?.();
  }

  componentDidUpdate(previous_props: ChunkBoundaryProps, previous_state: ChunkBoundaryState) {
    if (previous_state.error && this.state.error && previous_props.reset_key !== this.props.reset_key) {
      this.setState({ error: null });
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (!chunk_errors.has(error)) throw error;
    return this.props.fallback ?? null;
  }
}

export function PageLoadError() {
  return (
    <div className="xe_page">
      <div className="xe_empty-hero" role="alert">
        <WarningIcon size={48} />
        <p>Couldn't load this page - check your connection and try again</p>
        <button type="button" className="xe_btn xe_btn--accent" onClick={() => window.location.reload()}>
          <RefreshIcon size={14} />
          Reload
        </button>
      </div>
    </div>
  );
}
