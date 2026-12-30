import type { DetailField } from './AdminDetailGrid';
import { EMPTY_FACT } from '../adminFacts';

export function AdminFactList({ fields, columns = false }: { fields: DetailField[]; columns?: boolean }) {
  return (
    <dl className={columns
      ? 'mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-x-4 gap-y-3 text-sm'
      : 'mt-2 divide-y divide-slate-200 text-sm'}>
      {fields.map(({ label, value }) => (
        <div key={String(label)} className={columns
          ? `min-w-0 ${typeof value === 'string' && value.length > 72 ? 'col-span-full' : ''}`
          : 'grid grid-cols-1 gap-x-3 gap-y-1 py-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]'}>
          <dt className={columns ? 'mb-0.5 font-medium text-xs text-slate-600' : 'break-words text-slate-600'}>{label}</dt>
          <dd className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${value === EMPTY_FACT ? 'text-slate-500' : 'text-slate-900'}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
