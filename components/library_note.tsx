import type { ReactNode } from 'react';
import { useLibrary } from '../context/library_context';
import { Spinner } from './spinner';

export function LibraryNote({ children }: { children: ReactNode }) {
  const { initializing } = useLibrary();
  return (
    <p className="xe_empty-note">
      {initializing ? (
        <>
          <Spinner size={14} /> Initializing...
        </>
      ) : (
        children
      )}
    </p>
  );
}
