import { useRef } from 'react';
import { Search, X } from 'lucide-react';
import type { Filters } from '../../services/operations';
import { AdminSelect } from './AdminSelect';
import { AdminButton } from './ui/AdminButton';
import { ADMIN_INPUT_CLASS, ADMIN_RADII } from './ui/tokens';

export function AdminSearchToolbar({ label, placeholder = 'Name, phone or reference', filters, onFilter }: {
  label: string;
  placeholder?: string;
  filters: Filters;
  onFilter: (next: Filters) => void;
}) {
  const searchInput = useRef<HTMLInputElement>(null);

  function applySearch(sort = filters.sort || 'newest') {
    onFilter({ ...filters, search: searchInput.current?.value.trim() || '', sort, page: '0' });
  }

  return (
    <form
      role="search"
      aria-label={`Search ${label}`}
      className="grid w-full max-w-xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_9rem]"
      onSubmit={(event) => {
        event.preventDefault();
        applySearch();
      }}
    >
      <div className="relative min-w-0">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" aria-hidden="true" />
        <input
          ref={searchInput}
          type="search"
          aria-label={`Search ${label}`}
          placeholder={placeholder}
          defaultValue={filters.search || ''}
          autoComplete="off"
          className={`peer ${ADMIN_INPUT_CLASS} pl-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none`}
        />
        <button
          type="button"
          aria-label="Clear search"
          className={`absolute right-1 top-1 grid h-7 w-7 place-items-center ${ADMIN_RADII.tag} text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-blue-700 peer-placeholder-shown:hidden`}
          onClick={() => {
            if (!searchInput.current) return;
            searchInput.current.value = '';
            if (filters.search) applySearch();
            else searchInput.current.focus();
          }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <AdminButton type="submit" variant="primary" size="md">Search</AdminButton>
      <AdminSelect
        ariaLabel={`Sort ${label}`}
        className="col-span-2 w-36 sm:col-span-1"
        value={filters.sort || 'newest'}
        options={[{ id: 'newest', label: 'Newest first' }, { id: 'oldest', label: 'Oldest first' }]}
        onChange={applySearch}
      />
    </form>
  );
}
