import { AlertCircle, RefreshCw, Truck } from 'lucide-react';
import { AdminButton } from '../admin/ui/AdminButton';
import { AdminCard } from '../admin/ui/AdminCard';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS } from '../admin/ui/tokens';

export function PartnerError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
    <AlertCircle size={16} aria-hidden="true" />
    <span className="flex-1 min-w-0 break-words">{message}</span>
    {onRetry && <AdminButton size="sm" onClick={onRetry} icon={<RefreshCw size={14} />}>Retry</AdminButton>}
  </div>;
}

export function VehicleSelect({ vehicles, value, onChange, allowAll }: {
  vehicles: { id: string; title: string; reference?: string }[];
  value: string;
  onChange: (id: string) => void;
  allowAll?: boolean;
}) {
  return <label className={`grid w-full max-w-xs gap-1.5 ${ADMIN_LABEL_CLASS}`}>
    Vehicle
    <select className={ADMIN_INPUT_CLASS} value={value} onChange={(event) => onChange(event.target.value)}>
      {allowAll && <option value="">All vehicles</option>}
      {vehicles.map(({ id, title, reference }) => <option key={id} value={id}>{title}{reference ? ' · ' + reference : ''}</option>)}
    </select>
  </label>;
}

export function NoVehicles({ title = 'No published vehicles yet' }: { title?: string }) {
  return <AdminCard>
    <div className="grid justify-items-center gap-2 py-10 text-center">
      <span className="grid size-10 place-items-center rounded-lg bg-blue-50 text-blue-700"><Truck size={20} /></span>
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="text-sm text-slate-600">Vehicles appear here once Moveon publishes them.</p>
    </div>
  </AdminCard>;
}
