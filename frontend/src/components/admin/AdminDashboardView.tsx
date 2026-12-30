import {
  ArrowRight,
  CalendarCheck,
  CalendarPlus,
  ClipboardCheck,
  Inbox,
  MessageSquare,
  PlusCircle,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { human } from '../../services/admin';
import { type Filters, type Item, type ResponseData } from '../../services/operations';
import { AdminPagination } from './AdminPagination';
import { StatusBadge } from './StatusBadge';
import { formatMetricValue, formatRowSummary, formatShortDate } from './adminUi';
import { AdminButton } from './ui/AdminButton';
import { AdminCard } from './ui/AdminCard';
import { ADMIN_MONO_TAG_CLASS } from './ui/tokens';

type MetricItem = NonNullable<ResponseData['metrics']>[number];

const VEHICLE_COUNTS = [
  { key: 'Total vehicles', label: 'Total vehicles' },
  { key: 'Free vehicles today', label: 'Free today' },
];

const QUEUES = [
  {
    title: 'Customer enquiries',
    icon: MessageSquare,
    metrics: [
      { key: 'Awaiting owner response', label: 'Awaiting response' },
      { key: 'Cancelled enquiries', label: 'Cancelled' },
    ],
  },
  {
    title: 'Rental owner listings',
    icon: ClipboardCheck,
    metrics: [
      { key: 'Pending approvals', label: 'Pending approvals' },
      { key: 'Approved listings', label: 'Approved' },
    ],
  },
  {
    title: 'Booking schedule',
    icon: CalendarCheck,
    metrics: [
      { key: 'Confirmed bookings', label: 'Confirmed bookings' },
      { key: 'Upcoming handovers', label: 'Upcoming handovers' },
      { key: 'Cancelled', label: 'Cancelled bookings' },
    ],
  },
  {
    title: 'Finance follow-up',
    icon: Wallet,
    metrics: [
      { key: 'Pending payouts', label: 'Pending payouts to owners' },
      { key: 'Unpaid balances', label: 'Payments due from customers' },
    ],
  },
];

export function AdminDashboardView({
  data,
  filters,
  page,
  can,
  onFilter,
  onGo,
  onJump,
  onSelect,
}: {
  data: ResponseData;
  filters: Filters;
  page: number;
  can: (k: string) => boolean;
  onFilter: (next: Filters) => void;
  onGo: (section: string, id?: string, filters?: Filters, action?: string) => void;
  onJump?: (section: string, filters: Filters) => void;
  onSelect: (r: Item) => void;
}) {
  const metrics = new Map(
    (data.metrics || [])
      .filter(({ target }) =>
        !target || can(target.section === 'fleet' ? 'vehicles' : target.section),
      )
      .map((metric) => [metric.label, metric]),
  );
  const recent = data.recent || [];
  const showActivity = !filters.metric && (can('enquiries') || can('bookings'));

  const handleMetricClick = (m: MetricItem) => {
    if (m.target) {
      if (onJump) onJump(m.target.section, m.target.filters);
      else onGo(m.target.section, undefined, m.target.filters);
    } else {
      onFilter({ ...filters, metric: m.label, page: '0' });
    }
  };

  return (
    <div className="mvm-admin-clean flex flex-col gap-5">
      <section
        aria-label="Rental operations and quick actions"
        className="relative isolate overflow-hidden rounded-2xl bg-[#1E40AF] px-5 py-7 sm:px-8 sm:py-9 text-white shadow-sm"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-12 -z-10 h-80 w-80 rounded-full border border-white/15 ring-[36px] ring-white/5"
        />
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <h2 className="font-headline text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Rental operations
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#DBEAFE]">
              Review listing requests, follow up on enquiries, and manage active rentals.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {['vehicles', 'owners', 'finance', 'documents'].every(can) && (
              <AdminButton
                variant="secondary"
                size="sm"
                onClick={() => onGo('drafts')}
                icon={<PlusCircle className="w-4 h-4" />}
              >
                Add vehicle
              </AdminButton>
            )}
            {can('bookings') && (
              <AdminButton
                variant="secondary"
                size="sm"
                onClick={() => onGo('bookings', undefined, {}, 'create')}
                icon={<CalendarPlus className="w-4 h-4" />}
              >
                Create booking
              </AdminButton>
            )}
          </div>
        </div>
      </section>

      {VEHICLE_COUNTS.some(({ key }) => metrics.has(key)) && (
        <dl aria-label="Vehicle counts" className="flex w-fit flex-wrap gap-x-5 gap-y-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
          {VEHICLE_COUNTS.map(({ key, label }) => {
            const metric = metrics.get(key);
            if (!metric) return null;
            return (
              <div key={key} className="flex items-baseline gap-2">
                <dt className="text-xs font-medium text-[#475569]">{label}</dt>
                <dd className="text-sm font-semibold tabular-nums text-[#1E40AF]">
                  {formatMetricValue(metric)}
                </dd>
              </div>
            );
          })}
        </dl>
      )}

      {QUEUES.some((queue) => queue.metrics.some(({ key }) => metrics.has(key))) && (
        <section aria-label="Operational queues" className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4 items-start">
          {QUEUES.map(({ title, icon: Icon, metrics: entries }) => {
            const items = entries.flatMap(({ key, label }) => {
              const metric = metrics.get(key);
              return metric ? [{ label, metric }] : [];
            });
            if (!items.length) return null;
            return (
              <AdminCard key={title} title={title} icon={<Icon className="h-4 w-4" />} padding="none">
                <ul className="divide-y divide-[#F1F5F9]">
                  {items.map(({ label, metric }) => (
                    <li key={metric.label}>
                      <button
                        type="button"
                        data-clean=""
                        onClick={() => handleMetricClick(metric)}
                        className="group flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#EFF6FF] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1D4ED8]"
                      >
                        <span className="text-sm font-medium text-[#334155]">{label}</span>
                        <span className="flex min-w-0 shrink-0 items-center gap-2">
                          <strong className="text-sm tabular-nums text-[#1E40AF]">{formatMetricValue(metric)}</strong>
                          <ArrowRight className="h-3.5 w-3.5 text-[#64748B] group-hover:text-[#1D4ED8]" aria-hidden="true" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </AdminCard>
            );
          })}
        </section>
      )}

      {/* Recent Enquiries & Bookings */}
      {showActivity && (
        <AdminCard
          ariaLabel="Recent enquiries and bookings"
          title="Recent activity"
          icon={<Inbox className="w-4 h-4" />}
          padding="none"
        >
          {!recent.length && (
            <p className="px-5 py-7 text-sm text-[#64748B]">No recent enquiries or bookings.</p>
          )}
          <div className="divide-y divide-[#F1F5F9]">
            {recent.map((r) => (
              <div
                key={r.id}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`${ADMIN_MONO_TAG_CLASS} shrink-0`}>{String(r.reference)}</span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#0F172A] truncate">
                      {String(r.name || r.customer || '—')}
                    </p>
                    <p className="text-[12.5px] text-[#64748B] truncate mt-0.5">
                      {r.source ? `${human(String(r.source))} enquiry` : 'Booking'}
                      {r.city ? ` · ${String(r.city)}` : ''}
                      {r.created_at ? ` · ${formatShortDate(r.created_at)}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <StatusBadge status={r.status} />
                  <AdminButton
                    variant="secondary"
                    size="xs"
                    onClick={() => onSelect(r)}
                    iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Open
                  </AdminButton>
                </div>
              </div>
            ))}
          </div>
        </AdminCard>
      )}

      {/* Drill-down Metric Records */}
      {filters.metric && <AdminCard
        ariaLabel="Metric records"
        title={
          <span>
            {filters.metric}{' '}
            <span className="font-mono text-[13px] font-medium text-[#1D4ED8] ml-1 tabular-nums">
              · {data.count}
            </span>
          </span>
        }
        actions={
          filters.metric ? (
            <AdminButton
              variant="ghost"
              size="xs"
              onClick={() => {
                const rest = { ...filters };
                delete rest.metric;
                onFilter(rest);
              }}
              icon={<X className="w-3.5 h-3.5" />}
            >
              Clear metric filter
            </AdminButton>
          ) : undefined
        }
        padding="none"
        footer={
          data.count > 15 ? (
            <AdminPagination
              page={page}
              count={data.count}
              onPageChange={(nextPage) => onFilter({ ...filters, page: String(nextPage) })}
            />
          ) : undefined
        }
      >
        {!data.count ? (
          <div className="p-10 text-center text-[#64748B]">
            <div className="w-10 h-10 rounded-[10px] bg-[#EFF6FF] border border-[#DBEAFE] text-[#1D4ED8] inline-flex items-center justify-center mb-3">
              <Search className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-[13.5px] text-[#334155] font-medium">
              No matching records for this filter.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {data.rows.map((r) => (
              <div
                key={r.id}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className={`${ADMIN_MONO_TAG_CLASS} text-[#1D4ED8]`}>
                      {String(r.reference || r.name || r.action || r.id)}
                    </span>
                    <span className="text-[13.5px] font-medium text-[#0F172A] truncate">
                      {formatRowSummary(r)}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-[#64748B] mt-1">
                    {[r.kind, r.period, r.start, r.end, r.source, formatShortDate(r.date || r.created_at)]
                      .filter((v) => v && v !== '—')
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusBadge
                    status={r.status || r.account || r.action || (r.active ? 'active' : 'inactive')}
                  />
                  <AdminButton
                    variant="secondary"
                    size="xs"
                    onClick={() => onSelect(r)}
                    iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Open
                  </AdminButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminCard>}
    </div>
  );
}
