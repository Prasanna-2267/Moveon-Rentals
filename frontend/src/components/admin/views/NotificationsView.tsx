import { ArrowRight, Bell, CalendarDays, RotateCcw, Truck } from 'lucide-react';
import { human } from '../../../services/admin';
import { show, type Filters, type Item, type ResponseData } from '../../../services/operations';
import { AdminPagination } from '../AdminPagination';
import { AdminSearchToolbar } from '../AdminSearchToolbar';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';

export interface NotificationsViewProps {
  data: ResponseData;
  path: string;
  filters: Filters;
  filterKeys: string[];
  page: number;
  canRetry: boolean;
  retrying: string;
  onFilter: (next: Filters) => void;
  onSelect: (r: Item) => void;
  onRetry: (r: Item) => void;
}

function ReadStateBadge({ read }: { read: boolean }) {
  return read ? (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] text-[11.5px] font-medium whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-[#94A3B8] shrink-0" aria-hidden="true" />
      <span>Read</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] text-[11.5px] font-medium whitespace-nowrap">
      <span
        className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] animate-pulse shrink-0"
        aria-hidden="true"
      />
      <span>Unread</span>
    </span>
  );
}

export function NotificationsView({ data, path, filters, canRetry, retrying, onFilter, onSelect, onRetry }: NotificationsViewProps) {
  const groups = data.notificationGroups;
  const unread = groups ? groups.bookings.unread + groups.vehicles.unread : 0;
  const panels = [
    { id: 'bookings' as const, title: 'Bookings', icon: <CalendarDays size={17} />, pageKey: 'bookingPage', description: 'Bookings, customer enquiries and payments' },
    { id: 'vehicles' as const, title: 'Vehicle listings', icon: <Truck size={17} />, pageKey: 'vehiclePage', description: 'Listing submissions, reviews and owners' },
  ];
  return <div className="mvm-admin-clean grid min-w-0 gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-blue-50 text-blue-700"><Bell size={20} /></span>
        <div><h2 className="text-base font-semibold text-slate-900">Notification centre</h2>
          <p className="mt-0.5 text-xs text-slate-500">Updates across your rental operations</p></div>
      </div>
      <div className="flex items-center gap-2 text-sm" aria-live="polite">
        <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-700"><strong>{data.count}</strong> total</span>
        <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-blue-700"><strong>{unread}</strong> unread</span>
      </div>
    </div>
    <AdminSearchToolbar key={path} label="notifications" placeholder="Search notifications or reference" filters={filters}
      onFilter={(next) => onFilter({ ...next, bookingPage: '0', vehiclePage: '0' })} />
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
      {panels.map((panel) => {
        const group = groups?.[panel.id];
        const rows = group?.rows ?? data.rows.filter((row) => ['vehicles', 'owners', 'drafts'].includes(String(row.section)) === (panel.id === 'vehicles'));
        const count = group?.count ?? rows.length;
        return <AdminCard key={panel.id} ariaLabel={panel.title + ' notifications'} title={panel.title} subtitle={panel.description}
          icon={panel.icon} padding="none" className="min-w-0"
          badge={<span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700">{count} total{group ? ` / ${group.unread} unread` : ''}</span>}
          footer={count > 15 ? <AdminPagination page={Number(filters[panel.pageKey]) || 0} count={count}
            onPageChange={(next) => onFilter({ ...filters, [panel.pageKey]: String(next) })} /> : undefined}>
          {rows.length ? <ul className="divide-y divide-slate-100">
            {rows.map((row) => <li key={row.id} className={`min-w-0 border-l-2 p-4 ${row.read ? 'border-l-transparent' : 'border-l-blue-600 bg-blue-50/30'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="break-all font-mono text-xs font-medium text-slate-700">{String(row.reference || human(String(row.section || 'Update')))}</span>
                <ReadStateBadge read={Boolean(row.read)} />
              </div>
              <p className="mt-2 break-words text-sm font-semibold leading-6 text-slate-900">{human(String(row.action || row.status || 'New update'))}</p>
              <p className="mt-1 break-words text-sm leading-6 text-slate-600">{String(row.message || row.title || 'An update is available for this record.')}</p>
              {Boolean(row.failure) && <p className="mt-2 break-words text-xs text-rose-700">{String(row.failure)}</p>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <time dateTime={String(row.created_at || '')} className="text-xs text-slate-500">{show('created_at', row.created_at)}</time>
                <div className="flex gap-2">
                  {Boolean(row.failure) && canRetry && <AdminButton size="xs" disabled={Boolean(retrying) && retrying !== row.id}
                    loading={retrying === row.id} icon={<RotateCcw size={14} />} onClick={() => onRetry(row)}>Retry</AdminButton>}
                  <AdminButton size="xs" variant="outline" iconRight={<ArrowRight size={14} />} onClick={() => onSelect(row)}>Open</AdminButton>
                </div>
              </div>
            </li>)}
          </ul> : <div className="px-5 py-12 text-center"><Bell size={24} className="mx-auto mb-3 text-slate-400" />
            <p className="text-sm font-medium text-slate-700">No matching notifications</p>
            <p className="mt-1 text-xs text-slate-500">Updates will appear here as activity happens.</p></div>}
        </AdminCard>;
      })}
    </div>
  </div>;
}
