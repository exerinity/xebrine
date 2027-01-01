import { SortAscendingIcon, SortDescendingIcon } from './icons';
import { Select } from './select';

export interface SortOption<T extends string> {
  value: T;
  label: string;
}

export type SortDirection = 'asc' | 'desc';

interface SortSelectProps<T extends string> {
  value: T;
  onChange(value: T): void;
  options: readonly SortOption<T>[];
  direction?: SortDirection;
  onDirectionChange?(direction: SortDirection): void;
}

export function SortSelect<T extends string>({
  value,
  onChange,
  options,
  direction,
  onDirectionChange
}: SortSelectProps<T>) {
  return (
    <div className="xe_sort-control">
      <Select value={value} onChange={onChange} options={options} ariaLabel="Sort by" />
      {direction && onDirectionChange && (
        <button
          type="button"
          className="xe_sort-direction"
          onClick={() => onDirectionChange(direction === 'asc' ? 'desc' : 'asc')}
          title={`Sort ${direction === 'asc' ? 'descending' : 'ascending'}`}
          aria-label={`Sort ${direction === 'asc' ? 'ascending' : 'descending'}; activate to sort ${direction === 'asc' ? 'descending' : 'ascending'}`}
        >
          {direction === 'asc' ? <SortAscendingIcon size={16} /> : <SortDescendingIcon size={16} />}
        </button>
      )}
    </div>
  );
}
