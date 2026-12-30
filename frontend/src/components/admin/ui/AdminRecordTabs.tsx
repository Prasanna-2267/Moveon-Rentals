import { createContext, useContext, useId, useState, type ReactNode } from 'react';

const RecordTabContext = createContext({ baseId: '', selected: '', printAll: false });

interface RecordTab {
  id: string;
  label: string;
}

export function AdminRecordTabs({ label, tabs, disabled, onChange, children, printAll = false }: {
  label: string;
  tabs: RecordTab[];
  disabled?: boolean;
  onChange?: (id: string) => void;
  children: ReactNode;
  printAll?: boolean;
}) {
  const baseId = useId();
  const [value, setValue] = useState(tabs[0]?.id);
  const selected = tabs.find(({ id }) => id === value)?.id ?? tabs[0]?.id ?? '';

  function select(id: string) {
    if (disabled || id === selected) return;
    setValue(id);
    onChange?.(id);
  }

  return (
    <RecordTabContext.Provider value={{ baseId, selected, printAll }}>
      <div className="min-w-0">
        <div role="tablist" aria-label={label} className={`flex overflow-x-auto border-b border-slate-200 bg-white ${printAll ? 'print:hidden' : ''}`}>
          {tabs.map(({ id, label: title }, index) => (
            <button
              key={id}
              id={`${baseId}-tab-${id}`}
              type="button"
              data-clean=""
              role="tab"
              aria-selected={id === selected}
              aria-controls={`${baseId}-panel-${id}`}
              aria-disabled={disabled && id !== selected ? true : undefined}
              tabIndex={id === selected ? 0 : -1}
              onClick={() => select(id)}
              onKeyDown={(event) => {
                const last = tabs.length - 1;
                const positions: Record<string, number> = {
                  ArrowLeft: index === 0 ? last : index - 1,
                  ArrowRight: index === last ? 0 : index + 1,
                  Home: 0,
                  End: last,
                };
                const next = tabs[positions[event.key]];
                if (!next || disabled) return;
                event.preventDefault();
                select(next.id);
                document.getElementById(`${baseId}-tab-${next.id}`)?.focus();
              }}
              className={`shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-[13px] font-semibold focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${
                id === selected
                  ? 'border-blue-700 text-blue-800'
                  : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {title}
            </button>
          ))}
        </div>
        {children}
      </div>
    </RecordTabContext.Provider>
  );
}

export function AdminRecordPanel({ id, children, lazy = false }: { id: string; children: ReactNode; lazy?: boolean }) {
  const { baseId, selected, printAll } = useContext(RecordTabContext);
  return (
    <div
      id={`${baseId}-panel-${id}`}
      role="tabpanel"
      aria-labelledby={`${baseId}-tab-${id}`}
      tabIndex={0}
      hidden={id !== selected}
      className={`min-w-0 pt-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${printAll ? 'print:!block' : ''}`}
    >
      {(!lazy || id === selected || printAll) && children}
    </div>
  );
}
