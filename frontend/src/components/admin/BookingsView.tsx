import { useState } from 'react';
import { AlertTriangle, ArrowRight, CalendarCheck, Search } from 'lucide-react';
import { human } from '../../services/admin';
import { cancellationLabel } from '../../services/bookingCancellation';
import { show, type Filters, type Item, type ResponseData } from '../../services/operations';
import { AdminPagination } from './AdminPagination';
import { AdminSearchToolbar } from './AdminSearchToolbar';
import { StatusBadge } from './StatusBadge';
import { formatShortDate } from './adminUi';
import { AdminButton } from './ui/AdminButton';
import { AdminCard } from './ui/AdminCard';
import { AdminDataTable, type AdminColumn } from './ui/AdminDataTable';
import { AdminDetailGrid, type DetailField } from './ui/AdminDetailGrid';
import { AdminSegmentedTabs, type SegmentedTabItem } from './ui/AdminSegmentedTabs';
import { ADMIN_MONO_TAG_CLASS, ADMIN_RADII } from './ui/tokens';

const BOOKING_STATUSES: SegmentedTabItem[] = [
  { id: '', label: 'All Bookings' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];
const OTHER_STATUSES: SegmentedTabItem[] = [
  { id: 'draft', label: 'Draft' },
  { id: 'awaiting_confirmation', label: 'Awaiting confirmation' },
];

export function BookingFinancialSummary({
  row: r,
  canFinance,
}: {
  row: Item;
  canFinance: boolean;
}) {
  const status = String(r.status || 'draft');
  const fields: DetailField[] = [
    {
      label: 'Vehicle',
      value: String(r.listing_title || r.title || '—'),
    },
    {
      label: 'Customer',
      value: String(r.customer || '—') + (r.phone ? ' · ' + String(r.phone) : ''),
    },
    {
      label: 'Owner',
      value: String(r.owner_name || '—'),
    },
    {
      label: 'Schedule & Agreement',
      value: `${String(r.start || '—')} → ${String(r.end || '—')} · ${human(String(r.agreement || 'pending'))}`,
      mono: true,
    },
    {
      label: 'Customer rent',
      value:
        (r.rent != null ? show('rent', r.rent) : '—'),
      mono: true,
    },
  ];

  if (canFinance) {
    fields.push(
      {
        label: 'Paid / Balance',
        value: `${show('paid', r.paid ?? 0)} paid · ${show('balance', r.balance ?? 0)} due`,
        mono: true,
      },
      {
        label: 'Commission & Owner Payable',
        value: (
          <div className="flex flex-col gap-1">
            <span>
              {r.commission != null ? show('commission', r.commission) : '—'} comm ·{' '}
              {r.payable != null ? show('payable', r.payable) : '—'} owner
            </span>
            {r.collectorReview === true && (
              <span className="text-[12px] font-medium text-[#B45309]">
                Review the collector on earlier payments before settling.
              </span>
            )}
            {Number(r.ownerReceivable) > 0 && (
              <span className="text-[12px] font-medium text-[#BE123C]">
                {show('ownerReceivable', r.ownerReceivable)} due from owner
              </span>
            )}
          </div>
        ),
        mono: true,
      },
      {
        label: 'Owner Payout & Deposit Held',
        value: `${show('payout', r.payout ?? 0)} paid · ${show('held', r.held ?? 0)} held`,
        mono: true,
      },
    );
  }
  if (status === 'cancelled') {
    fields.push({ label: 'Cancellation', value: cancellationLabel(r.cancelledBy) },
      { label: 'Cancelled on', value: formatShortDate(r.cancelled) },
      { label: 'Cancellation details', value: String(r.cancellation || '—') });
    if (canFinance) fields.push(
      { label: 'Rental refund pending', value: show('amount', r.rentalRefundDue ?? 0) },
      { label: 'Deposit still held', value: show('amount', r.cancelledDepositHeld ?? 0) },
    );
  }

  return (
    <AdminCard
      ariaLabel="Booking and financial summary"
      title="Booking summary"
      icon={<CalendarCheck className="w-4 h-4" />}
      padding="md"
    >
      {Boolean(r.overdueConflict) && (
        <div
          role="alert"
          className="mb-4 rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C] flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Overdue return affects next confirmed booking on this vehicle.</span>
        </div>
      )}
      <AdminDetailGrid fields={fields} columns={4} />
    </AdminCard>
  );
}

export function BookingsView({
  data,
  filters,
  page,
  onFilter,
  onSelect,
}: {
  data: ResponseData;
  filters: Filters;
  page: number;
  onFilter: (next: Filters) => void;
  onSelect: (r: Item) => void;
}) {
  const currentStatus = filters.status || '';
  const [searchOpen, setSearchOpen] = useState(Boolean(filters.search));

  const columns: AdminColumn<Item>[] = [
    {
      key: 'booking',
      header: 'Booking & Vehicle',
      render: (r) => {
        const vehicleTitle = String(r.listing_title || r.title || 'Vehicle not assigned');
        const customer = String(r.customer || r.name || '—');
        return (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
              {r.period ? (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                  {human(String(r.period))}
                </span>
              ) : null}
              {Boolean(r.overdueConflict) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  <span>Overdue conflict</span>
                </span>
              )}
            </div>
            <p className="text-[13.5px] font-semibold text-[#0F172A] mt-1 truncate max-w-md">
              {vehicleTitle}
            </p>
            <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
              <span className="font-medium text-[#334155]">{customer}</span>
              {r.phone ? (
                <span className="font-mono ml-1.5 tabular-nums">{String(r.phone)}</span>
              ) : null}
              {r.city ? <span> · {String(r.city)}</span> : null}
            </p>
          </div>
        );
      },
    },
    {
      key: 'schedule',
      header: 'Schedule',
      hideOnMobile: true,
      render: (r) => (
        <div>
          <span className="text-[12.5px] font-medium text-[#0F172A] tabular-nums">
            {formatShortDate(r.start)} → {formatShortDate(r.end)}
          </span>
          {r.agreement ? (
            <span className="block text-[11.5px] text-[#64748B] mt-0.5">
              Agreement: {human(String(r.agreement))}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'rent',
      header: 'Rent & Payment',
      render: (r) => (
        <div>
          <span className="text-[13px] font-semibold text-[#0F172A] tabular-nums">
            {r.rent != null ? show('rent', r.rent) : '—'}
          </span>
          {r.payment != null ? (
            <span className="block text-[11.5px] text-[#64748B] mt-0.5">{String(r.payment)}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={String(r.status || 'draft')}
        label={r.status === 'cancelled' ? cancellationLabel(r.cancelledBy) : undefined} />,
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
        items={BOOKING_STATUSES}
        moreItems={OTHER_STATUSES}
        moreLabel={OTHER_STATUSES.find(({ id }) => id === currentStatus)?.label ?? 'More statuses'}
        value={currentStatus}
        onChange={(st) => onFilter({ ...filters, status: st, page: '0' })}
        ariaLabel="Filter bookings by status"
        rightSlot={
          <AdminButton variant="secondary" size="sm" icon={<Search className="w-4 h-4" />}
            aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>
            Find bookings
          </AdminButton>
        }
      />
      {searchOpen && (
        <AdminSearchToolbar label="bookings" placeholder="Customer, vehicle or reference" filters={filters} onFilter={onFilter} />
      )}

      <AdminCard
        ariaLabel="Bookings list"
        title="Rental bookings"
        icon={<CalendarCheck className="w-4 h-4" />}
        badge={
          <span className={`font-mono text-[12px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-0.5 ${ADMIN_RADII.tag} border border-[#BFDBFE] tabular-nums`}>
            {data.count} {data.count === 1 ? 'booking' : 'bookings'}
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
          ariaLabel="Rental bookings table"
          columns={columns}
          rows={data.rows}
          rowKey={(r) => r.id}
          onRowClick={onSelect}
          emptyState={{
            icon: <CalendarCheck className="w-5 h-5" />,
            title: 'No matching bookings',
            description: 'Try changing your status filter or create a new booking.',
          }}
          mobileRender={(r) => {
            const status = String(r.status || 'draft');
            const vehicleTitle = String(r.listing_title || r.title || 'Vehicle not assigned');
            const customer = String(r.customer || r.name || '—');

            return (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
                    {Boolean(r.overdueConflict) && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        <span>Overdue</span>
                      </span>
                    )}
                  </div>
                  <StatusBadge status={status} label={status === 'cancelled' ? cancellationLabel(r.cancelledBy) : undefined} />
                </div>

                <div>
                  <p className="text-[14px] font-semibold text-[#0F172A] truncate">{vehicleTitle}</p>
                  <p className="text-[12.5px] text-[#64748B] mt-0.5">
                    <span className="font-medium text-[#334155]">{customer}</span>
                    {r.city ? ` · ${String(r.city)}` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                  <div className="text-[12px] text-[#64748B] tabular-nums">
                    <div>
                      {formatShortDate(r.start)} → {formatShortDate(r.end)}
                    </div>
                    <div className="font-semibold text-[#0F172A] mt-0.5">
                      {r.rent != null ? show('rent', r.rent) : '—'}
                      {r.payment != null ? (
                        <span className="font-normal text-[#64748B]"> · {String(r.payment)}</span>
                      ) : null}
                    </div>
                  </div>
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
