import { PartnerPriceRequests } from '../PartnerPriceRequests';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarCheck, CalendarDays, FileText, MapPin, Truck } from 'lucide-react';
import type { PartnerApplication, PartnerBooking, PartnerVehicle } from '../../services/partner';
import { money } from '../../services/admin';
import { cancellationLabel } from '../../services/bookingCancellation';
import { StatusBadge } from '../admin/StatusBadge';
import { BookingFactGrid, BookingFactGroup } from '../admin/BookingDetailGroups';
import { formatShortDate, formatStatusLabel } from '../admin/adminUi';
import { AdminCard } from '../admin/ui/AdminCard';
import { AdminButton } from '../admin/ui/AdminButton';
import { AdminDataTable, type AdminColumn } from '../admin/ui/AdminDataTable';
import { AdminRecordPanel, AdminRecordTabs } from '../admin/ui/AdminRecordTabs';
import { AdminSegmentedTabs } from '../admin/ui/AdminSegmentedTabs';
import { AdminPagination } from '../admin/AdminPagination';
import { ADMIN_MONO_TAG_CLASS, adminButtonClass } from '../admin/ui/tokens';
import { NoVehicles, VehicleSelect } from './PartnerControls';

function rentalDates(row: PartnerBooking) {
  return row.start === row.end ? formatShortDate(row.start) : `${formatShortDate(row.start)} – ${formatShortDate(row.end)}`;
}

const bookingStatuses = [
  { id: '', label: 'All Bookings' }, { id: 'confirmed', label: 'Confirmed' }, { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' }, { id: 'cancelled', label: 'Cancelled' },
];

const bookingColumns: AdminColumn<PartnerBooking>[] = [
  { key: 'reference', header: 'Booking & vehicle', render: (row) => <>
    <span className={ADMIN_MONO_TAG_CLASS}>{row.reference}</span>
    <strong className="mt-1 block break-words text-slate-900">{row.vehicle}</strong>
  </> },
  { key: 'dates', header: 'Rental dates', render: (row) => <>{rentalDates(row)}<span className="block text-xs text-slate-600">{formatStatusLabel(row.period)}</span></> },
  { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status}
    label={row.status === 'cancelled' ? cancellationLabel(row.cancellation?.by) : undefined} /> },
  { key: 'amount', header: 'Your rental amount', align: 'right', render: (row) => <strong>{money(row.owner_amount)}</strong> },
];

export function PartnerVehicles({ vehicles, applications, onDetails, onCalendar, onBookings }: {
  vehicles: PartnerVehicle[];
  applications: PartnerApplication[];
  onDetails: (vehicle: string) => void;
  onCalendar: (vehicle: string) => void;
  onBookings: (vehicle: string) => void;
}) {
  const published = new Set(vehicles.map(({ id }) => id));
  const otherApplications = applications.filter(({ id }) => !published.has(id));
  if (!vehicles.length && !otherApplications.length) return <NoVehicles />;
  return <>
    {vehicles.length > 0 && <div className="grid items-start gap-4 xl:grid-cols-2">
    {[...vehicles].sort((a, b) => (b.visits ?? 0) - (a.visits ?? 0) || (b.booking_count ?? 0) - (a.booking_count ?? 0)).map((vehicle) => <AdminCard key={vehicle.id} title={vehicle.title} subtitle={vehicle.reference}
      icon={<Truck size={17} />} badge={<StatusBadge status="published" />}>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-slate-600">
        <span className="inline-flex items-center gap-1.5"><MapPin size={14} aria-hidden="true" />{vehicle.city}</span>
        <span>{({ truck: 'Food truck', cart: 'Food cart', trailer: 'Food trailer' } as Record<string, string>)[vehicle.category] || formatStatusLabel(vehicle.category)}</span>
        {vehicle.available_from && <span>Available from {formatShortDate(vehicle.available_from)}</span>}
      </div>
      <div className="my-3 flex gap-4 rounded-lg bg-blue-50 p-3 text-sm"><span><strong>{vehicle.visits ?? 0}</strong> visits</span><span><strong>{vehicle.booking_count ?? 0}</strong> bookings</span></div>
      <PartnerPriceRequests id={vehicle.id} rates={vehicle.rates} requests={vehicle.price_requests} onChanged={() => { window.dispatchEvent(new Event('focus')); }} />
      <p className="my-3 break-words text-sm leading-6 text-slate-700">{vehicle.summary}</p>
      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <AdminButton size="sm" variant="outline" icon={<FileText size={15} />} onClick={() => onDetails(vehicle.id)}>View details</AdminButton>
        <AdminButton size="sm" variant="outline" icon={<CalendarDays size={15} />} onClick={() => onCalendar(vehicle.id)}>Calendar</AdminButton>
        <AdminButton size="sm" icon={<CalendarCheck size={15} />} onClick={() => onBookings(vehicle.id)}>Bookings</AdminButton>
        <Link data-clean="" className={adminButtonClass('ghost', 'sm')} to={'/vehicles/' + vehicle.id}>
          View listing <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </AdminCard>)}
    </div>}
    {otherApplications.length > 0 && <AdminCard title="Listing applications" icon={<FileText size={16} />} padding="none">
      <ul className="divide-y divide-slate-200">
        {otherApplications.map(({ id, title, reference, city, status }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold text-slate-900">{title}</p>
              <p className="mt-1 text-xs text-slate-600">{reference} · {city}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={status} />
              <AdminButton variant="outline" size="sm" onClick={() => onDetails(id)}>View details</AdminButton>
            </div>
          </li>
        ))}
      </ul>
    </AdminCard>}
  </>;
}

export function PartnerBookings({ bookings, vehicles, selected, onVehicle }: {
  bookings: PartnerBooking[];
  vehicles: PartnerVehicle[];
  selected: string;
  onVehicle: (id: string) => void;
}) {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [bookingId, setBookingId] = useState('');
  const options = new Map(vehicles.map(({ id, title, reference }) => [id, { id, title, reference }]));
  for (const booking of bookings) {
    if (!options.has(booking.listing_id)) options.set(booking.listing_id, { id: booking.listing_id, title: booking.vehicle, reference: '' });
  }
  const vehicle = options.has(selected) ? selected : '';
  const rows = bookings.filter((row) => (!vehicle || row.listing_id === vehicle) && (!status || row.status === status));
  const visiblePage = Math.min(page, Math.max(0, Math.ceil(rows.length / 15) - 1));
  const detail = rows.find(({ id }) => id === bookingId);
  const openBooking = (row: PartnerBooking) => (
    <AdminButton size="xs" variant="outline" iconRight={<ArrowRight size={14} />}
      onClick={(event) => { event.stopPropagation(); setBookingId(row.id); }} aria-label={'Open booking ' + row.reference}>Open</AdminButton>
  );
  if (detail) {
    return <AdminCard title="Booking details" subtitle={detail.reference} icon={<CalendarCheck size={16} />} padding="none"
      badge={<StatusBadge status={detail.status} label={detail.status === 'cancelled' ? cancellationLabel(detail.cancellation?.by) : undefined} />}
      actions={<AdminButton size="sm" variant="outline" icon={<ArrowLeft size={14} />}
        onClick={() => setBookingId('')}>Back to bookings</AdminButton>}>
      <AdminRecordTabs key={detail.id} label="Booking sections" tabs={[
        { id: 'details', label: 'Booking details' }, { id: 'payments', label: 'Payments' },
      ]}>
        <AdminRecordPanel id="details">
          <BookingFactGrid>
            <BookingFactGroup title="Vehicle" fields={[{ label: 'Vehicle name', value: detail.vehicle }]} />
            <BookingFactGroup title="Rental schedule" fields={[
              { label: 'Start date', value: formatShortDate(detail.start) },
              { label: 'End date', value: formatShortDate(detail.end) },
              { label: 'Rental type', value: formatStatusLabel(detail.period) },
            ]} />
            {detail.status === 'cancelled' && <BookingFactGroup title="Cancellation" fields={[
              { label: 'Status', value: cancellationLabel(detail.cancellation?.by) },
              ...(detail.cancellation?.date ? [{ label: 'Cancelled on', value: formatShortDate(detail.cancellation.date) }] : []),
              ...(detail.cancellation?.note ? [{ label: 'Cancellation details', value: detail.cancellation.note }] : []),
            ]} />}
          </BookingFactGrid>
        </AdminRecordPanel>
        <AdminRecordPanel id="payments">
          <BookingFactGrid>
            <BookingFactGroup title="Owner payments" fields={[
              { label: 'Your rental amount', value: detail.owner_amount === null ? 'Under review' : money(detail.owner_amount) },
              { label: 'Paid to you', value: money(detail.paid_out) },
              ...(detail.payout_status ? [{ label: 'Outstanding payout', value: detail.remaining === null ? 'Under review' : money(detail.remaining) }] : []),
            ]} />
          </BookingFactGrid>
        </AdminRecordPanel>
      </AdminRecordTabs>
    </AdminCard>;
  }
  return <div className="mvm-admin-clean flex min-w-0 flex-col gap-4">
    <AdminSegmentedTabs ariaLabel="Booking status" items={bookingStatuses} value={status}
      onChange={(next) => { setStatus(next); setPage(0); }}
      rightSlot={options.size > 0 && <div className="w-64 max-w-[75vw]">
        <VehicleSelect vehicles={[...options.values()]} value={vehicle}
          onChange={(next) => { onVehicle(next); setPage(0); }} allowAll />
      </div>} />
    <AdminCard title="Rental bookings" icon={<CalendarCheck size={16} />} padding="none"
      badge={<span className={ADMIN_MONO_TAG_CLASS}>{rows.length} {rows.length === 1 ? 'booking' : 'bookings'}</span>}
      footer={<AdminPagination page={visiblePage} count={rows.length} onPageChange={setPage} />}>
      <AdminDataTable rows={rows.slice(visiblePage * 15, visiblePage * 15 + 15)} rowKey={(row) => row.id}
        onRowClick={(row) => setBookingId(row.id)}
        columns={[...bookingColumns, { key: 'open', header: <span className="sr-only">Action</span>, align: 'right', render: openBooking }]}
        ariaLabel="Rental bookings" emptyState={{ title: 'No bookings for this selection' }}
        mobileRender={(row) => <div className="space-y-2">
          <div className="flex flex-wrap justify-between gap-2">
            <strong className="text-sm text-slate-900">{row.vehicle}</strong>
            <StatusBadge status={row.status} label={row.status === 'cancelled' ? cancellationLabel(row.cancellation?.by) : undefined} />
          </div>
          <p className="text-xs text-slate-600">{row.reference} · {rentalDates(row)}</p>
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <p className="text-sm font-semibold text-slate-900">{money(row.owner_amount)}</p>
            {openBooking(row)}
          </div>
        </div>} />
    </AdminCard>
  </div>;
}
