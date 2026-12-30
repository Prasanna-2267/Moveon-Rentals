import type { ReactNode } from 'react';

export interface DetailField {
  label: ReactNode;
  value: ReactNode;
  mono?: boolean;
  span?: 1 | 2 | 3;
}

export interface AdminDetailGridProps {
  fields: DetailField[];
  columns?: 2 | 3 | 4;
  className?: string;
}

const GRID_COLS: Record<NonNullable<AdminDetailGridProps['columns']>, string> = {
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

const SPAN_CLASSES: Record<NonNullable<DetailField['span']>, string> = {
  1: '',
  2: 'sm:col-span-2',
  3: 'sm:col-span-2 xl:col-span-3',
};

export function AdminDetailGrid({ fields, columns = 3, className = '' }: AdminDetailGridProps) {
  if (!fields.length) return null;

  return (
    <dl className={`mvm-admin-clean grid ${GRID_COLS[columns]} gap-x-5 gap-y-4 ${className}`}>
      {fields.map((field, idx) => (
        <div
          key={typeof field.label === 'string' ? `${field.label}-${idx}` : idx}
          className={`min-w-0 rounded-[8px] bg-[#F8FAFC] border border-[#F1F5F9] px-3.5 py-2.5 ${
            field.span ? SPAN_CLASSES[field.span] : ''
          }`}
        >
          <dt className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
            {field.label}
          </dt>
          <dd
            className={`mt-1 text-[13.5px] font-medium text-[#0F172A] break-words ${
              field.mono ? 'font-mono tabular-nums text-[12.5px]' : ''
            }`}
          >
            {field.value ?? '—'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
