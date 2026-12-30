import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  UserPlus,
  X,
} from 'lucide-react';
import { admin, createCommandKeys, human } from '../services/admin';
import type { Item, ResponseData } from '../services/operations';
import { today } from '../../../shared/enquiries';
import { AdminDatePicker } from './admin/AdminDatePicker';
import { AdminSelect } from './admin/AdminSelect';
import { AdminButton } from './admin/ui/AdminButton';
import { AdminCard } from './admin/ui/AdminCard';
import { AdminSegmentedTabs } from './admin/ui/AdminSegmentedTabs';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS, ADMIN_RADII } from './admin/ui/tokens';

const styles: Record<string, string> = {
  confirmed: 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]',
  active: 'bg-[#1D4ED8] text-white border border-[#1D4ED8]',
  cancelled: 'bg-rose-50 text-rose-800 border border-rose-200',
  hold: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
  tentative: 'bg-[#EFF6FF] text-[#1D4ED8] border border-dashed border-[#93C5FD]',
  awaiting_confirmation: 'bg-[#EEF2FF] text-[#4338CA] border border-dashed border-[#A5B4FC]',
  owner: 'bg-[#F8FAFC] text-[#334155] border border-[#CBD5E1]',
  maintenance: 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]',
  inspection: 'bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE]',
  pickup_buffer: 'bg-teal-50 text-teal-800 border border-teal-200',
  dropoff_buffer: 'bg-teal-50 text-teal-800 border border-teal-200',
  payment_hold: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
};

const BLOCKING_STATUSES = new Set([
  'confirmed',
  'active',
  'hold',
  'owner',
  'maintenance',
  'inspection',
  'pickup_buffer',
  'dropoff_buffer',
  'payment_hold',
]);

const legend: [string, string][] = [
  ['confirmed', 'Confirmed'],
  ['active', 'Active rental'],
  ['hold', 'Temporary hold'],
  ['tentative', 'Tentative enquiry'],
  ['awaiting_confirmation', 'Awaiting confirmation'],
  ['owner', 'Owner block'],
  ['maintenance', 'Maintenance'],
  ['inspection', 'Inspection'],
  ['pickup_buffer', 'Pickup / drop-off buffer'],
  ['payment_hold', 'Payment hold'],
  ['cancelled', 'Cancelled'],
];

const VIEW_MODES = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PERIOD_OPTIONS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'event', label: 'Event' },
];

const BLOCK_KIND_OPTIONS = [
  { id: 'hold', label: 'Temporary hold' },
  { id: 'owner', label: 'Owner block' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'inspection', label: 'Inspection' },
];

export interface AvailabilityCalendarProps {
  start: string;
  end: string;
  entries: Item[];
  open?: (item: Item) => void;
  move: (date: string) => void;
  vehicles?: { id: string; label: string }[];
  selectedVehicleId?: string;
  viewMode?: string;
  canBook?: boolean;
  onSelectVehicle?: (listingId: string) => void;
  onChangeView?: (view: string) => void;
  onOpenFullForm?: (seed: Partial<Item>, block: boolean) => void;
  onBlockDay?: (day: string) => void;
  onBookingCreated?: (bookingId: string) => void;
  onRefresh?: () => void;
}

export function AvailabilityCalendar({
  start,
  end,
  entries,
  open,
  move,
  vehicles,
  selectedVehicleId = '',
  viewMode = 'week',
  canBook = false,
  onSelectVehicle,
  onChangeView,
  onOpenFullForm,
  onBlockDay,
  onBookingCreated,
  onRefresh,
}: AvailabilityCalendarProps) {
  const duration = Math.max(1, 1 + Math.round((Date.parse(end) - Date.parse(start)) / 86400000));
  const offset = (day: number) =>
    new Date(Date.parse(start) + day * 86400000).toISOString().slice(0, 10);
  const days = Array.from({ length: duration }, (_, index) => offset(index));
  const todayStr = today();

  const dialogTitleId = useId();
  const [modalOpen, setModalOpen] = useState(false);
  const [bookingChoices, setBookingChoices] = useState<ResponseData['choices'] | null>(null);
  const [choicesLoading, setChoicesLoading] = useState(false);
  const [choicesError, setChoicesError] = useState('');

  const [listingId, setListingId] = useState(selectedVehicleId);
  const [customerMode, setCustomerMode] = useState<'existing' | 'new' | 'none'>('existing');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [period, setPeriod] = useState('daily');
  const [bookingStart, setBookingStart] = useState(todayStr);
  const [bookingEnd, setBookingEnd] = useState(todayStr);
  const [assigned, setAssigned] = useState('');
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [blockKind, setBlockKind] = useState('hold');
  const [blockExpires, setBlockExpires] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdBanner, setCreatedBanner] = useState<{ text: string; bookingId?: string } | null>(
    null,
  );
  const commandKey = useRef(createCommandKeys());
  const submitLock = useRef(false);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitLock.current) setModalOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const loadBookingChoices = () => {
    if (choicesLoading) return;
    setBookingChoices(null);
    setChoicesLoading(true);
    setChoicesError('');
    admin<ResponseData>('ops/bookings')
      .then((res) => setBookingChoices(res.choices || {}))
      .catch((err) => setChoicesError((err as Error).message))
      .finally(() => setChoicesLoading(false));
  };

  const openQuickBookingModal = (day: string) => {
    commandKey.current = createCommandKeys();
    setListingId(selectedVehicleId || '');
    setCustomerMode('existing');
    setCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setPeriod('daily');
    setBookingStart(day);
    setBookingEnd(day);
    setAssigned('');
    setConfirmOverride(false);
    setBlockKind('hold');
    setBlockExpires('');
    setBlockReason('');
    setSubmitError('');
    setModalOpen(true);
    loadBookingChoices();
  };

  const name = customerName.trim();
  const phone = customerPhone.replace(/[\s()-]/g, '');
  const bookingFields = {
    listing_id: listingId,
    period,
    start: bookingStart,
    end: bookingEnd,
    assigned,
    ...(customerMode === 'existing'
      ? { customer_id: customerId }
      : { name, phone }),
    ...(confirmOverride ? { confirm: true } : {}),
  };
  const blockFields = {
    listing_id: listingId,
    kind: blockKind,
    start: bookingStart,
    end: bookingEnd,
    ...(blockKind === 'hold' && blockExpires ? { expires: blockExpires } : {}),
    reason: blockReason.trim() || 'Reserved without customer',
  };

  const handleQuickBookingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    setSubmitError('');
    if (!listingId) {
      setSubmitError('Select a vehicle to mark booked.');
      return;
    }
    if (!bookingStart || !bookingEnd) {
      setSubmitError('Select both start and end dates.');
      return;
    }
    if (bookingStart < today() || bookingEnd < bookingStart) {
      setSubmitError(bookingStart < today()
        ? 'Choose today or a later start date.'
        : 'End date must be on or after the start date.');
      return;
    }
    if (customerMode === 'existing' && !customerId) {
      setSubmitError('Select an existing customer, choose New customer, or choose No customer.');
      return;
    }
    if (customerMode === 'new' && (!name || !/^\+[1-9]\d{7,14}$/.test(phone))) {
      setSubmitError('Enter the customer name and a valid phone number with its country code.');
      return;
    }

    submitLock.current = true;
    setSubmitBusy(true);
    try {
      const block = customerMode === 'none';
      const path = block ? 'ops/calendar' : 'ops/bookings';
      const payload = block
        ? { action: 'block', ...blockFields }
        : { action: 'create', confirmBooking: true, ...bookingFields };
      const result = await admin<{ id: string }>(path, { ...payload, key: commandKey.current(path, payload) });
      setModalOpen(false);
      setCreatedBanner(block ? { text: 'Dates blocked on calendar without a customer.' } : {
        text: 'Booking confirmed and dates reserved.',
        bookingId: result.id,
      });
      onRefresh?.();
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      submitLock.current = false;
      setSubmitBusy(false);
    }
  };

  const overdueByListing = new Set(
    entries
      .filter((e) => e.status === 'active' && String(e.end) === '9999-12-31')
      .map((e) => e.listing_id),
  );
  const hasConflict = entries.some(
    (e) => e.status === 'confirmed' && overdueByListing.has(e.listing_id),
  );


  const schedule = days.map((day) => {
    const matches = entries.filter((entry) =>
      (!selectedVehicleId || entry.listing_id === selectedVehicleId)
      && String(entry.start) <= day
      && String(entry.end) >= day,
    );
    return { day, matches, blocked: matches.some((entry) => BLOCKING_STATUSES.has(String(entry.status))) };
  });
  const occupiedDays = schedule.filter(({ blocked }) => blocked).length;
  const freeDays = selectedVehicleId ? days.length - occupiedDays : 0;

  const bookingDay = start <= todayStr && todayStr <= end ? todayStr : start;
  const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Date(date).toLocaleDateString('en-IN', { ...options, timeZone: 'Asia/Kolkata' });
  const range = viewMode === 'month'
    ? formatDate(start, { month: 'long', year: 'numeric' })
    : duration === 1
      ? formatDate(start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : `${formatDate(start, { day: 'numeric', month: 'short' })} – ${formatDate(end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const monthOffset = viewMode === 'month' ? (new Date(start).getUTCDay() + 6) % 7 : 0;

  return (
    <>
      <AdminCard
        ariaLabel="Reservations"
        title="Availability schedule"
        subtitle={range}
        icon={<CalendarDays className="w-4 h-4" />}
        padding="none"
        actions={canBook ? (
          <AdminButton variant="primary" onClick={() => openQuickBookingModal(bookingDay)}
            icon={<CalendarPlus className="h-4 w-4" />}>
            Mark booked
          </AdminButton>
        ) : undefined}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Calendar dates">
            <div className="inline-flex gap-1">
              <AdminButton aria-label="Previous period" title="Previous period"
                onClick={() => move(offset(viewMode === 'month' ? -1 : -duration))}
                icon={<ChevronLeft className="h-4 w-4" />} className="w-9 !px-0" />
              <AdminButton aria-label="Next period" title="Next period"
                onClick={() => move(offset(duration))}
                icon={<ChevronRight className="h-4 w-4" />} className="w-9 !px-0" />
            </div>
            <AdminButton onClick={() => move(todayStr)}>Today</AdminButton>
            <div className="w-40 max-w-full">
              <AdminDatePicker value={start} ariaLabel="Jump to date" allowClear={false}
                onChange={(day) => { if (day) move(day); }} />
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {onSelectVehicle && (
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <span className={ADMIN_LABEL_CLASS}>Vehicle</span>
                <AdminSelect className="min-w-0 flex-1 sm:w-56"
                  ariaLabel="Vehicle" value={selectedVehicleId}
                  options={[{ id: '', label: 'All vehicles' }, ...(vehicles || [])]}
                  onChange={onSelectVehicle} />
              </div>
            )}
            {onChangeView && (
              <AdminSegmentedTabs items={VIEW_MODES} value={viewMode} onChange={onChangeView} ariaLabel="Calendar view" />
            )}
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 p-4 sm:p-5">
          {createdBanner && (
            <div
              role="status"
              className="rounded-[10px] border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-[13px] text-[#047857] flex items-center justify-between gap-3 flex-wrap"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{createdBanner.text}</span>
              </span>
              <div className="flex items-center gap-2">
                {createdBanner.bookingId && onBookingCreated && (
                  <AdminButton
                    variant="outline"
                    size="xs"
                    iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={() => onBookingCreated(createdBanner.bookingId!)}
                  >
                    View booking
                  </AdminButton>
                )}
                <button
                  type="button"
                  data-clean=""
                  aria-label="Dismiss notification"
                  onClick={() => setCreatedBanner(null)}
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#047857] hover:bg-[#D1FAE5] transition-colors"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            {selectedVehicleId && (
              <p className="text-sm font-medium text-slate-700">
                <span className="font-semibold text-emerald-700">{freeDays} free</span>
                <span className="mx-2 text-slate-400" aria-hidden="true">·</span>
                {occupiedDays} blocked {occupiedDays === 1 ? 'day' : 'days'}
              </p>
            )}
            <ul aria-label="Calendar status legend" className="flex flex-wrap gap-x-4 gap-y-1.5">
              {legend.map(([key, label]) => (
                <li key={key} className="flex items-center gap-1.5 text-xs text-slate-600">
                  <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${styles[key]}`} />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          {hasConflict && (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Overdue return overlaps a confirmed booking on the same vehicle. Record the return or
                notify customers.
              </span>
            </div>
          )}

          <div
            role="region"
            aria-label={`${viewMode} schedule`}
            tabIndex={viewMode === 'week' ? 0 : undefined}
            className={`grid min-w-0 gap-px border border-slate-200 bg-slate-200 ${ADMIN_RADII.card} ${
              viewMode === 'week'
                ? 'grid-flow-col auto-cols-[minmax(10rem,1fr)] snap-x snap-proximity overflow-x-auto overscroll-x-contain scroll-smooth motion-reduce:scroll-auto focus-visible:outline-blue-600'
                : `grid-cols-1 overflow-hidden ${viewMode === 'month' ? 'sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7' : ''}`
            }`}
          >
            {viewMode === 'month' && (
              <>
                {WEEKDAYS.map((weekday) => (
                  <div key={weekday} className="hidden bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 xl:block">
                    {weekday}
                  </div>
                ))}
                {Array.from({ length: monthOffset }, (_, index) => (
                  <div key={index} aria-hidden="true" className="hidden bg-slate-50 xl:block" />
                ))}
              </>
            )}
            {schedule.map(({ day, matches, blocked }) => {
              const isToday = day === todayStr;
              const isFree = Boolean(selectedVehicleId) && !blocked;
              const canMarkDay = canBook && !blocked;

              return (
                <article key={day} className={`flex min-w-0 flex-col gap-2 p-3 ${duration > 1 ? 'min-h-28' : ''} ${viewMode === 'week' ? 'snap-start' : ''} ${
                  isToday ? 'bg-blue-50/70' : 'bg-white'
                }`}>
                  <header className="flex flex-wrap items-center justify-between gap-1">
                    <time dateTime={day} className={`text-xs font-semibold ${isToday ? 'text-blue-800' : 'text-slate-900'}`}>
                      {formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })}
                    </time>
                    {isToday && (
                      <span className={`${ADMIN_RADII.tag} bg-blue-100 px-1.5 py-0.5 text-[11px] font-semibold text-blue-800`}>
                        Today
                      </span>
                    )}
                  </header>
                  {isFree && <p className="text-xs font-medium text-emerald-700">Available</p>}
                  {!matches.length && !isFree && <p className="text-xs text-slate-500">No reservations</p>}
                  {matches.length > 0 && (
                    <ul className="grid gap-1.5">
                      {matches.map((entry) => {
                        const Entry = open ? 'button' : 'div';
                        return (
                          <li key={entry.id} className="min-w-0">
                            <Entry
                              {...(open ? { type: 'button', onClick: () => open(entry) } : {})}
                              data-clean=""
                              className={`block w-full break-words px-2 py-1.5 text-left text-xs leading-snug ${ADMIN_RADII.tag} ${
                                open ? 'hover:opacity-80 focus-visible:outline-blue-600' : ''
                              } ${styles[String(entry.status)] || 'bg-slate-100 text-slate-700'}`}
                            >
                              <span className="block font-semibold">{entry.status === 'cancelled' && entry.cancelledBy === 'moveon'
                                ? 'Cancelled by Moveon' : human(String(entry.status))}</span>
                              <span className="block">{String(entry.title || entry.reference || '')}</span>
                            </Entry>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {canMarkDay && (
                    <div className="mt-auto flex flex-wrap items-center gap-1">
                      <AdminButton variant="ghost" size="xs" onClick={() => openQuickBookingModal(day)}
                        aria-label={`Mark booked on ${day}`} icon={<CalendarPlus className="h-3.5 w-3.5" />}>
                        Book
                      </AdminButton>
                      {isFree && onBlockDay && (
                        <AdminButton variant="ghost" size="xs" onClick={() => onBlockDay(day)}
                          aria-label={`Block ${day}`} icon={<Ban className="h-3.5 w-3.5" />}>
                          Block
                        </AdminButton>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
            {viewMode === 'month' && Array.from({ length: (7 - (monthOffset + days.length) % 7) % 7 }, (_, index) => (
              <div key={index} aria-hidden="true" className="hidden bg-slate-50 xl:block" />
            ))}
          </div>
        </div>
      </AdminCard>

      {/* Quick Mark Booked & Assign Customer Modal */}
      {modalOpen && (
        <div
          className="mvm-admin-clean fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-[2px]"
          onClick={() => {
            if (!submitBusy) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={dialogTitleId}
            onClick={(e) => e.stopPropagation()}
            className={`max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto bg-white border border-[#E2E8F0] shadow-[0_20px_44px_-8px_rgba(15,23,42,0.22)] ${ADMIN_RADII.card}`}
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-[8px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] inline-flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3
                    id={dialogTitleId}
                    className="text-[15px] font-semibold text-[#0F172A] truncate"
                  >
                    Mark booked
                  </h3>
                  <p className="text-[12px] text-[#64748B] truncate">
                    Reserve vehicle dates with or without a customer.
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-clean=""
                aria-label="Close modal"
                disabled={submitBusy}
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-[8px] inline-flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleQuickBookingSubmit} className="p-5 flex flex-col gap-4">
              {choicesLoading && (
                <div
                  role="status"
                  className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[12.5px] text-[#475569] flex items-center gap-2"
                >
                  <Loader2 className="w-4 h-4 text-[#1D4ED8] animate-spin shrink-0" aria-hidden="true" />
                  <span>Loading customers and assignees…</span>
                </div>
              )}

              {choicesError && (
                <div
                  role="alert"
                  className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[12.5px] text-[#BE123C] flex items-center justify-between gap-2"
                >
                  <span>{choicesError}</span>
                  <AdminButton variant="danger" size="xs" onClick={loadBookingChoices}>
                    Retry
                  </AdminButton>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <span className={ADMIN_LABEL_CLASS}>Vehicle</span>
                <AdminSelect
                  ariaLabel="Vehicle"
                  value={listingId}
                  placeholder="Select vehicle"
                  options={[{ id: '', label: 'Select vehicle…' }, ...(vehicles || [])]}
                  onChange={setListingId}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex flex-col items-start gap-2">
                  <span className={ADMIN_LABEL_CLASS}>Customer</span>
                  <div
                    role="group"
                    aria-label="Customer assignment mode"
                    className="inline-flex flex-wrap items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-[8px] p-0.5 gap-0.5"
                  >
                    <button
                      type="button"
                      data-clean=""
                      aria-pressed={customerMode === 'existing'}
                      onClick={() => setCustomerMode('existing')}
                      className={`h-7 px-2.5 rounded-[6px] text-[11.5px] font-medium transition-colors ${
                        customerMode === 'existing'
                          ? 'bg-[#1D4ED8] text-white font-semibold'
                          : 'bg-transparent text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      Assign existing customer
                    </button>
                    <button
                      type="button"
                      data-clean=""
                      aria-pressed={customerMode === 'new'}
                      onClick={() => setCustomerMode('new')}
                      className={`h-7 px-2.5 rounded-[6px] text-[11.5px] font-medium transition-colors ${
                        customerMode === 'new'
                          ? 'bg-[#1D4ED8] text-white font-semibold'
                          : 'bg-transparent text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      New customer
                    </button>
                    <button
                      type="button"
                      data-clean=""
                      aria-pressed={customerMode === 'none'}
                      onClick={() => setCustomerMode('none')}
                      className={`h-7 px-2.5 rounded-[6px] text-[11.5px] font-medium transition-colors ${
                        customerMode === 'none'
                          ? 'bg-[#1D4ED8] text-white font-semibold'
                          : 'bg-transparent text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      No customer
                    </button>
                  </div>
                </div>

                {customerMode === 'existing' ? (
                  <AdminSelect
                    ariaLabel="Existing customer"
                    value={customerId}
                    placeholder="Select existing customer…"
                    options={[
                      { id: '', label: 'Select existing customer…' },
                      ...(bookingChoices?.customer_id || []),
                    ]}
                    onChange={setCustomerId}
                  />
                ) : customerMode === 'new' ? (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                      <span>Name</span>
                      <input
                        type="text"
                        data-clean=""
                        required
                        placeholder="Customer full name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className={ADMIN_INPUT_CLASS}
                      />
                    </label>
                    <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                      <span>Phone (+91…)</span>
                      <input
                        type="tel"
                        data-clean=""
                        required
                        placeholder="+919876543210"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className={ADMIN_INPUT_CLASS}
                      />
                    </label>
                  </div>
                ) : (
                  <p className="text-[12px] text-[#64748B]">
                    Save a calendar hold or block without creating a booking or customer record.
                  </p>
                )}
              </div>

              {customerMode === 'none' ? (
                <>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className={ADMIN_LABEL_CLASS}>Hold / Block Type</span>
                      <AdminSelect
                        value={blockKind}
                        options={BLOCK_KIND_OPTIONS}
                        onChange={setBlockKind}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className={ADMIN_LABEL_CLASS}>Start date</span>
                      <AdminDatePicker ariaLabel="Start date" value={bookingStart} onChange={setBookingStart} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className={ADMIN_LABEL_CLASS}>End date</span>
                      <AdminDatePicker ariaLabel="End date" value={bookingEnd} onChange={setBookingEnd} />
                    </div>
                  </div>

                  {blockKind === 'hold' && (
                    <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                      <span>Hold expiry (IST, optional)</span>
                      <input
                        type="datetime-local"
                        data-clean=""
                        value={blockExpires}
                        onChange={(e) => setBlockExpires(e.target.value)}
                        className={ADMIN_INPUT_CLASS}
                      />
                    </label>
                  )}

                  <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                    <span>Reason / Note</span>
                    <input
                      type="text"
                      data-clean=""
                      placeholder="e.g. Reserved offline / no customer assigned"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      className={ADMIN_INPUT_CLASS}
                    />
                  </label>
                </>
              ) : (
                <>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className={ADMIN_LABEL_CLASS}>Period</span>
                      <AdminSelect
                        value={period}
                        options={PERIOD_OPTIONS}
                        onChange={setPeriod}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className={ADMIN_LABEL_CLASS}>Start</span>
                      <AdminDatePicker ariaLabel="Start date" value={bookingStart} onChange={setBookingStart} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className={ADMIN_LABEL_CLASS}>End</span>
                      <AdminDatePicker ariaLabel="End date" value={bookingEnd} onChange={setBookingEnd} />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className={ADMIN_LABEL_CLASS}>Assigned staff (optional)</span>
                    <AdminSelect
                      value={assigned}
                      placeholder="Unassigned"
                      options={[
                        { id: '', label: 'Unassigned' },
                        ...(bookingChoices?.assigned || []),
                      ]}
                      onChange={setAssigned}
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmOverride}
                      onChange={(e) => setConfirmOverride(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#3B82F6]/25"
                    />
                    <span>Confirm after reviewing warnings</span>
                  </label>
                </>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[12.5px] font-medium text-[#BE123C] flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2 flex-wrap">
                <div>
                  {onOpenFullForm && (
                    <AdminButton
                      variant="ghost"
                      size="sm"
                      disabled={submitBusy}
                      onClick={() => {
                        setModalOpen(false);
                        const block = customerMode === 'none';
                        onOpenFullForm(block ? blockFields : bookingFields, block);
                      }}
                    >
                      {customerMode === 'none' ? 'Full block form' : 'Full booking form'}
                    </AdminButton>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <AdminButton
                    variant="secondary"
                    size="sm"
                    disabled={submitBusy}
                    onClick={() => setModalOpen(false)}
                  >
                    Cancel
                  </AdminButton>
                  <AdminButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={submitBusy}
                    icon={<CalendarCheck className="w-4 h-4" />}
                  >
                    {customerMode === 'none' ? 'Block dates' : 'Confirm booking'}
                  </AdminButton>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
