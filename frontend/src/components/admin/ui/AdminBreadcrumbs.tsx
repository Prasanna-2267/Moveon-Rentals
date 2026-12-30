import { ChevronRight } from 'lucide-react';

export function AdminBreadcrumbs({ items }: {
  items: { label: string; onSelect?: () => void }[];
}) {
  return (
    <nav aria-label="Breadcrumb" className="print:hidden">
      <ol className="flex flex-wrap items-center gap-2 text-[12.5px] text-slate-600">
        {items.map(({ label, onSelect }, index) => (
          <li key={index} className="flex min-w-0 items-center gap-2">
            {index > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            {onSelect ? (
              <button type="button" data-clean="" onClick={onSelect}
                className="break-words rounded px-1 py-0.5 font-medium text-blue-700 hover:underline focus-visible:outline focus-visible:outline-blue-600">
                {label}
              </button>
            ) : <span aria-current="page" className="break-words font-semibold text-slate-900">{label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
