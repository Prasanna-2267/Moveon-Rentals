import { ArrowRight, MessageSquare } from 'lucide-react';
import { human } from '../../services/admin';
import { type Filters, type Item, type ResponseData } from '../../services/operations';
import { AdminPagination } from './AdminPagination';
import { AdminSearchToolbar } from './AdminSearchToolbar';
import { StatusBadge } from './StatusBadge';
import { formatShortDate } from './adminUi';
import { AdminButton } from './ui/AdminButton';
import { AdminCard } from './ui/AdminCard';
import { AdminDataTable, type AdminColumn } from './ui/AdminDataTable';
import { AdminSegmentedTabs, type SegmentedTabItem } from './ui/AdminSegmentedTabs';
import { ADMIN_MONO_TAG_CLASS, ADMIN_RADII } from './ui/tokens';

const QUICK_STATUSES: SegmentedTabItem[] = [
  { id: '', label: 'All Enquiries' },
  { id: 'new', label: 'New' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'converted', label: 'Converted' },
];
const OTHER_STATUSES: SegmentedTabItem[] = [
  { id: 'awaiting_owner_response', label: 'Awaiting owner response' },
  { id: 'availability_confirmed', label: 'Availability confirmed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'closed', label: 'Closed' },
];

export function EnquiriesView({
  data,
  path,
  filters,
  page,
  onFilter,
  onSelect,
}: {
  data: ResponseData;
  path: string;
  filters: Filters;
  page: number;
  onFilter: (next: Filters) => void;
  onSelect: (r: Item) => void;
}) {
  const currentStatus = filters.status || '';

  const columns: AdminColumn<Item>[] = [
    {
      key: 'reference',
      header: 'Reference & Source',
      render: (r) => {
        const source = r.source ? human(String(r.source)) : null;
        return (
          <div className="flex flex-col items-start gap-1">
            <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {source && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155]">
                  {source}
                </span>
              )}
              {r.period ? (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                  {human(String(r.period))}
                </span>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      key: 'customer',
      header: 'Customer & Vehicle',
      render: (r) => {
        const customerName = String(r.name || r.customer || '—');
        const sub =
          [r.listing_title, r.city, r.owner_name ? `Owner: ${String(r.owner_name)}` : '']
            .filter(Boolean)
            .join(' · ') || 'General enquiry';
        return (
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13.5px] font-semibold text-[#0F172A]">{customerName}</span>
              {r.phone ? (
                <span className="font-mono text-[12px] text-[#64748B] tabular-nums">
                  {String(r.phone)}
                </span>
              ) : null}
            </div>
            <p className="text-[12px] text-[#64748B] mt-0.5 truncate max-w-md">{sub}</p>
          </div>
        );
      },
    },
    {
      key: 'dates',
      header: 'Schedule / Received',
      hideOnMobile: true,
      render: (r) =>
        r.start || r.end ? (
          <div>
            <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B] block">
              Requested
            </span>
            <span className="text-[12.5px] font-medium text-[#0F172A] tabular-nums">
              {formatShortDate(r.start)} → {formatShortDate(r.end)}
            </span>
          </div>
        ) : (
          <div>
            <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B] block">
              Received
            </span>
            <span className="text-[12.5px] text-[#334155] tabular-nums">
              {formatShortDate(r.created_at)}
            </span>
          </div>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => {
        const status = String(r.status || 'new');
        return (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge status={status} pulse={status === 'new'} />
            {r.assigned ? (
              <span className="text-[11.5px] text-[#64748B]">
                Assigned: <strong className="font-medium text-[#0F172A]">{String(r.assigned)}</strong>
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'action',
      header: <span className="sr-only">Action</span>,
      align: 'right',
      render: (r) => (
        <AdminButton
          variant="outline"
          size="xs"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(r);
          }}
          iconRight={<ArrowRight className="w-3.5 h-3.5" />}
        >
          Open
        </AdminButton>
      ),
    },
  ];

  return (
    <div className="mvm-admin-clean min-w-0 flex flex-col gap-4">
      <AdminSegmentedTabs
        items={QUICK_STATUSES}
        moreItems={OTHER_STATUSES}
        moreLabel={OTHER_STATUSES.find(({ id }) => id === currentStatus)?.label ?? 'More statuses'}
        value={currentStatus}
        onChange={(st) => onFilter({ ...filters, status: st, page: '0' })}
        ariaLabel="Filter enquiries by status"
      />

      <AdminSearchToolbar key={path} label="enquiries" filters={filters} onFilter={onFilter} />

      <AdminCard
        ariaLabel="Customer enquiries"
        title="Enquiry Pipeline"
        icon={<MessageSquare className="w-4 h-4" />}
        badge={
          <span className={`font-mono text-[12px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-0.5 ${ADMIN_RADII.tag} border border-[#BFDBFE] tabular-nums`}>
            {data.count} {data.count === 1 ? 'enquiry' : 'enquiries'}
          </span>
        }
        padding="none"
        footer={
          <AdminPagination
            page={page}
            count={data.count}
            onPageChange={(nextPage) => onFilter({ ...filters, page: String(nextPage) })}
          />
        }
      >
        <AdminDataTable
          ariaLabel="Customer enquiries table"
          columns={columns}
          rows={data.rows}
          rowKey={(r) => r.id}
          onRowClick={onSelect}
          emptyState={{
            icon: <MessageSquare className="w-5 h-5" />,
            title: 'No matching enquiries',
            description: 'Adjust your status tab or search filters to view other enquiries.',
          }}
          mobileRender={(r) => {
            const status = String(r.status || 'new');
            const customerName = String(r.name || r.customer || '—');
            const source = r.source ? human(String(r.source)) : null;

            return (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
                    {source && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155]">
                        {source}
                      </span>
                    )}
                  </div>
                  <StatusBadge status={status} pulse={status === 'new'} />
                </div>

                <div>
                  <p className="text-[14px] font-semibold text-[#0F172A]">
                    {customerName}{' '}
                    {r.phone ? (
                      <span className="font-mono text-[12px] font-normal text-[#64748B]">
                        {String(r.phone)}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[12.5px] text-[#64748B] mt-0.5 truncate">
                    {[r.listing_title, r.city, r.owner_name ? `Owner: ${String(r.owner_name)}` : '']
                      .filter(Boolean)
                      .join(' · ') || 'General enquiry'}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                  <span className="text-[12px] text-[#64748B] tabular-nums">
                    {r.start || r.end
                      ? `${formatShortDate(r.start)} → ${formatShortDate(r.end)}`
                      : `Received ${formatShortDate(r.created_at)}`}
                  </span>
                  <AdminButton
                    variant="outline"
                    size="xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(r);
                    }}
                    iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Open
                  </AdminButton>
                </div>
              </div>
            );
          }}
        />
      </AdminCard>
    </div>
  );
}
