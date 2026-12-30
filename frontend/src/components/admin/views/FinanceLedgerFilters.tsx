import { useId, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { human } from '../../../services/admin';
import { choices, type Filters } from '../../../services/operations';
import { AdminDatePicker } from '../AdminDatePicker';
import { AdminSearchToolbar } from '../AdminSearchToolbar';
import { AdminSelect } from '../AdminSelect';
import { AdminButton } from '../ui/AdminButton';
import { ADMIN_LABEL_CLASS } from '../ui/tokens';

const EXTRA_FIELDS = ['kind', 'from', 'to'] as const;
const KINDS = [
  { id: '', label: 'All transaction types' },
  ...(choices('finance', 'kind') || '').split('|').filter(Boolean).map((id) => ({ id, label: human(id) })),
];

export function FinanceLedgerFilters({ filters, onFilter, kinds }: {
  filters: Filters;
  onFilter: (next: Filters) => void;
  kinds?: string[];
}) {
  const activeCount = EXTRA_FIELDS.filter((field) => filters[field]).length;
  const [expanded, setExpanded] = useState(activeCount > 0);
  const [error, setError] = useState('');
  const panelId = useId();

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-72">
          <AdminSearchToolbar label="payment records" filters={filters} onFilter={onFilter} />
        </div>
        <AdminButton
          aria-expanded={expanded}
          aria-controls={panelId}
          icon={<SlidersHorizontal className="h-4 w-4" />}
          onClick={() => setExpanded((value) => !value)}
        >
          {activeCount ? `Filters (${activeCount})` : 'Filters'}
        </AdminButton>
      </div>
      <form
        id={panelId}
        aria-label="Payment record filters"
        className={expanded ? 'grid min-w-0 max-w-4xl grid-cols-2 items-end gap-2 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))_auto]' : 'hidden'}
        onSubmit={(event) => {
          event.preventDefault();
          const values = Object.fromEntries(new FormData(event.currentTarget)) as Filters;
          if (values.from && values.to && values.from > values.to) {
            setError('The end date must be on or after the start date.');
            return;
          }
          onFilter({ ...filters, ...values, page: '0' });
        }}
      >
        <div className="col-span-2 grid min-w-0 gap-1.5 sm:col-span-1">
          <span className={ADMIN_LABEL_CLASS}>Transaction type</span>
          <AdminSelect name="kind" ariaLabel="Filter by transaction type" defaultValue={filters.kind || ''}
            options={kinds ? KINDS.filter(({ id }) => !id || kinds.includes(id)) : KINDS} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <span className={ADMIN_LABEL_CLASS}>From</span>
          <AdminDatePicker name="from" ariaLabel="From" defaultValue={filters.from} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <span className={ADMIN_LABEL_CLASS}>To</span>
          <AdminDatePicker name="to" ariaLabel="To" defaultValue={filters.to} />
        </div>
        <div className="col-span-full flex justify-end gap-2 lg:col-span-1">
          <AdminButton onClick={() => onFilter({ ...filters, kind: '', from: '', to: '', page: '0' })}>Clear filters</AdminButton>
          <AdminButton type="submit" variant="primary">Apply filters</AdminButton>
        </div>
        {error && <p role="alert" className="col-span-full text-sm text-red-700">{error}</p>}
      </form>
    </div>
  );
}
