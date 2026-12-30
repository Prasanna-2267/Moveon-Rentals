import { useState } from 'react';
import { ChevronUp, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { human } from '../../services/admin';
import { choices, fieldLabel, type Filters, type ResponseData } from '../../services/operations';
import { today } from '../../../../shared/enquiries';
import { AdminDatePicker } from './AdminDatePicker';
import { AdminSelect } from './AdminSelect';
import { AdminButton } from './ui/AdminButton';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS } from './ui/tokens';

const DATE_FIELDS = new Set(['from', 'to', 'window', 'requestedFrom', 'requestedTo']);

export function FilterToolbar({
  section,
  path,
  filters,
  filterKeys,
  report,
  choicesMap,
  onApply,
  onReset,
}: {
  section: string;
  path: string;
  filters: Filters;
  filterKeys: string[];
  report: boolean;
  choicesMap: ResponseData['choices'];
  onApply: (next: Filters) => void;
  onReset: () => void;
}) {
  const allKeys = ['search', ...(report ? ['groupBy'] : []), ...filterKeys, 'sort'].filter(Boolean);
  const primaryCount = Math.min(allKeys.length, 5);
  const hasExtra = allKeys.length > 5;
  const hasActiveExtra = allKeys.slice(primaryCount).some((k) => Boolean(filters[k]));
  const [expanded, setExpanded] = useState(hasActiveExtra);
  const [resetTick, setResetTick] = useState(0);

  const activeCount = allKeys.filter((k) => k !== 'sort' && Boolean(filters[k])).length;

  const renderField = (k: string, idx: number) => {
    const values = choices(section, k);
    const list = choicesMap[k];
    const isHidden = hasExtra && !expanded && idx >= primaryCount;

    return (
      <label
        key={k}
        className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS} ${
          k === 'search' ? 'sm:col-span-2 lg:col-span-2' : ''
        } ${isHidden ? 'hidden' : ''}`}
      >
        <span>{fieldLabel(k)}</span>
        {list ? (
          <AdminSelect
            ariaLabel={fieldLabel(k)}
            name={k}
            defaultValue={filters[k] || ''}
            options={[{ id: '', label: 'All' }, ...list]}
          />
        ) : values ? (
          <AdminSelect
            ariaLabel={fieldLabel(k)}
            name={k}
            defaultValue={filters[k] || (k === 'view' ? 'week' : '')}
            options={[
              ...(!['view', 'sort'].includes(k) ? [{ id: '', label: 'All' }] : []),
              ...values.split('|').map((v) => ({ id: v, label: human(v) })),
            ]}
          />
        ) : DATE_FIELDS.has(k) ? (
          <AdminDatePicker name={k} defaultValue={filters[k] || (k === 'window' ? today() : '')} />
        ) : (
          <input
            name={k}
            type="text"
            data-clean=""
            placeholder={k === 'search' ? 'Search reference, name, city, phone…' : ''}
            defaultValue={filters[k] || ''}
            className={ADMIN_INPUT_CLASS}
          />
        )}
      </label>
    );
  };

  return (
    <form
      key={`${path}:${resetTick}`}
      className="mvm-admin-clean bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      onSubmit={(e) => {
        e.preventDefault();
        onApply({
          ...filters,
          ...(Object.fromEntries(new FormData(e.currentTarget)) as Filters),
          page: '0',
        });
      }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3.5 items-end">
        {allKeys.map(renderField)}
      </div>

      {/* Action Footer */}
      <div className="mt-4 pt-3.5 border-t border-[#F1F5F9] flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          {hasExtra && (
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => setExpanded((v) => !v)}
              icon={
                expanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                )
              }
            >
              {expanded ? 'Fewer filters' : 'More filters'}
            </AdminButton>
          )}
          {activeCount > 0 && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11.5px] font-semibold tabular-nums">
              {activeCount} active {activeCount === 1 ? 'filter' : 'filters'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <AdminButton
            variant="secondary"
            size="sm"
            onClick={() => {
              setResetTick((n) => n + 1);
              onReset();
            }}
            icon={<RotateCcw className="w-3.5 h-3.5" />}
          >
            Reset
          </AdminButton>
          <AdminButton
            type="submit"
            variant="primary"
            size="sm"
            icon={<Search className="w-3.5 h-3.5" />}
          >
            Apply Filters
          </AdminButton>
        </div>
      </div>
    </form>
  );
}
