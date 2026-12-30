import { useEffect, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatShortDate, formatStatusLabel } from '../admin/adminUi';
import { AdminButton } from '../admin/ui/AdminButton';
import { AdminCard } from '../admin/ui/AdminCard';
import { AdminDatePicker } from '../admin/AdminDatePicker';
import { AdminSegmentedTabs } from '../admin/ui/AdminSegmentedTabs';
import type { PartnerCalendarData, PartnerVehicle } from '../../services/partner';
import { partnerRequest } from '../../services/partner';
import { cancellationLabel } from '../../services/bookingCancellation';
import { PartnerError, VehicleSelect } from './PartnerControls';

const dayStyles: Record<string, { label: string; tone: string; dot: string }> = {
  available: { label: 'Available', tone: 'bg-white text-slate-700', dot: 'bg-emerald-500' },
  rental: { label: 'Rental', tone: 'bg-blue-50 text-blue-900', dot: 'bg-blue-600' },
  logistics: { label: 'Pickup or drop-off', tone: 'bg-indigo-50 text-indigo-900', dot: 'bg-indigo-500' },
  hold: { label: 'Payment hold', tone: 'bg-amber-50 text-amber-900', dot: 'bg-amber-500' },
  unavailable: { label: 'Unavailable', tone: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
};
const calendarViews = [{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }];
const dayMs = 86_400_000;
const addDays = (date: string, offset: number) => new Date(Date.parse(date) + offset * dayMs).toISOString().slice(0, 10);

function dayGroup(status: string) {
  if (['active', 'confirmed', 'completed', 'overdue'].includes(status)) return 'rental';
  if (['pickup_buffer', 'dropoff_buffer'].includes(status)) return 'logistics';
  if (status === 'payment_hold') return 'hold';
  if (status === 'available') return 'available';
  return 'unavailable';
}

function shiftMonth(month: string, step: number) {
  const [year, index] = month.split('-').map(Number);
  return new Date(Date.UTC(year, index - 1 + step, 1)).toISOString().slice(0, 7);
}

export function PartnerCalendar({ vehicle, vehicles, today, onVehicle, onSessionLost, refreshCount }: {
  vehicle: PartnerVehicle;
  vehicles: PartnerVehicle[];
  today: string;
  onVehicle: (id: string) => void;
  onSessionLost: () => void;
  refreshCount: number;
}) {
  const [view, setView] = useState('month');
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: PartnerCalendarData; error?: string }>();
  const month = anchor.slice(0, 7);
  const from = view === 'month' ? month + '-01' : anchor;
  const duration = view === 'week' ? 7 : 1;
  const to = view === 'month' ? shiftMonth(month, 1) + '-01' : addDays(from, duration);
  const key = vehicle.id + '/' + from + '/' + to;
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams(view === 'month' ? { vehicle: vehicle.id, month } : { vehicle: vehicle.id, from, to });
    partnerRequest<PartnerCalendarData>('calendar?' + query, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data }); })
      .catch((error: Error & { status?: number }) => {
        if (controller.signal.aborted) return;
        if (error.status === 401 || error.status === 403) onSessionLost();
        else setResult({ key, error: error.message });
      });
    return () => controller.abort();
  }, [key, month, from, to, view, revision, refreshCount, onSessionLost, vehicle.id]);

  const data = result?.key === key ? result.data : undefined;
  const error = result?.key === key ? result.error : undefined;
  const first = new Date(from + 'T00:00:00Z');
  const count = (Date.parse(to) - first.valueOf()) / dayMs;
  const reserved = new Map(data?.days.map((day) => [day.day, day]));
  const describe = (iso: string) => {
    const day = reserved.get(iso);
    if (day) return { status: day.status, reference: day.reference };
    if (data?.overdue_from && iso >= data.overdue_from) return { status: 'overdue' };
    return { status: data?.available_from && iso < data.available_from ? 'unavailable' : 'available' };
  };
  const currentDay = selected >= from && selected < to ? selected : from;
  const selection = describe(currentDay);
  const label = (status: string) => status === 'overdue' ? 'Rental awaiting return' : formatStatusLabel(status);
  const blocked = data ? Array.from({ length: count }, (_, index) => describe(addDays(from, index)))
    .filter(({ status }) => status !== 'available').length : 0;
  const rangeLabel = view === 'month'
    ? first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    : view === 'day' ? formatShortDate(from) : `${formatShortDate(from)} – ${formatShortDate(addDays(to, -1))}`;
  const previous = view === 'month' ? shiftMonth(month, -1) + '-01' : addDays(anchor, -duration);
  const next = view === 'month' ? shiftMonth(month, 1) + '-01' : addDays(anchor, duration);
  function move(date: string) {
    if (date < '2000-01-01' || date > '2099-12-31') return;
    setAnchor(date);
    setSelected(date);
  }

  return <AdminCard title="Availability schedule" subtitle={rangeLabel} icon={<CalendarDays size={16} />}>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <VehicleSelect vehicles={vehicles} value={vehicle.id} onChange={onVehicle} />
      <AdminSegmentedTabs items={calendarViews} value={view} onChange={(next) => { setView(next); setAnchor(currentDay); }}
        ariaLabel="Calendar view" />
      <div className="flex flex-wrap items-center gap-2">
        <AdminButton size="sm" aria-label={'Previous ' + view} icon={<ChevronLeft size={16} />}
          disabled={previous < '2000-01-01'} onClick={() => move(previous)} />
        <AdminButton size="sm" aria-label={'Next ' + view} icon={<ChevronRight size={16} />}
          disabled={next > '2099-12-31'} onClick={() => move(next)} />
        <AdminButton size="sm" variant="outline" onClick={() => move(today)}>Today</AdminButton>
        <div className="w-[10.75rem]">
          <AdminDatePicker ariaLabel="Jump to date" value={anchor} todayDate={today} allowClear={false}
            minDate="2000-01-01"
            onChange={(date) => { if (date) move(date); }} />
        </div>
      </div>
    </div>
    <div className="mt-5">
      {error ? <PartnerError message={error} onRetry={() => setRevision((value) => value + 1)} />
        : !data ? <p role="status" className="py-10 text-center text-sm text-slate-600">Loading availability…</p>
        : <>
          <p className="mb-2 text-xs font-medium text-slate-600">{count - blocked} available · {blocked} blocked</p>
          <div className={`gap-px rounded-xl border border-slate-200 bg-slate-200 ${view === 'month' ? 'grid grid-cols-7 overflow-hidden'
            : view === 'week' ? 'grid grid-flow-col auto-cols-[minmax(9rem,1fr)] overflow-x-auto snap-x' : 'grid grid-cols-1'}`}
            aria-label="Calendar dates" tabIndex={view === 'week' ? 0 : undefined}>
            {view === 'month' && ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) =>
              <div key={day} className="bg-slate-50 py-2 text-center text-[11px] font-semibold text-slate-600 sm:text-xs">{day}</div>)}
            {view === 'month' && Array.from({ length: first.getUTCDay() }, (_, i) => <div key={i} className="bg-slate-50" aria-hidden="true" />)}
            {Array.from({ length: count }, (_, index) => {
              const iso = addDays(from, index);
              const { status } = describe(iso);
              const style = dayStyles[dayGroup(status)];
              return <button type="button" key={iso} data-clean="" aria-pressed={currentDay === iso}
                aria-current={iso === today ? 'date' : undefined} aria-label={formatShortDate(iso) + ', ' + label(status)}
                onClick={() => setSelected(iso)}
                className={`relative grid min-h-11 gap-1 text-xs font-medium focus-visible:z-10 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-blue-600 sm:min-h-16 sm:text-sm ${style.tone} ${currentDay === iso ? 'ring-2 ring-inset ring-blue-600' : ''}
                  ${view === 'month' ? 'place-content-center text-center' : 'min-h-24 snap-start place-content-start p-3 text-left'}`}>
                <span>{view === 'month' ? index + 1 : formatShortDate(iso)}</span>
                {view === 'month' ? <span aria-hidden="true" className={`mx-auto size-1.5 rounded-full ${style.dot}`} />
                  : <span className="flex items-center gap-1.5 text-xs"><span className={`size-2 rounded-full ${style.dot}`} />{label(status)}</span>}
              </button>;
            })}
          </div>
          <ul className="mt-3.5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
            {Object.values(dayStyles).map(({ label, dot }) => <li key={label} className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />{label}
            </li>)}
          </ul>
          <div aria-live="polite" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
            <strong className="text-slate-900">{formatShortDate(currentDay)}</strong>
            <span>{label(selection.status)}</span>
            {selection.reference && <span className="font-mono text-xs">{selection.reference}</span>}
          </div>
          {data.cancellations && data.cancellations.length > 0 && (
            <section className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm">
              <h3 className="font-semibold text-rose-900">Cancelled bookings</h3>
              <ul className="mt-2 space-y-1 text-rose-900">
                {data.cancellations.map((booking) => <li key={booking.reference} className="flex flex-wrap gap-x-2">
                  <strong>{cancellationLabel(booking.by)}</strong>
                  <span>{booking.reference} · {formatShortDate(booking.start)} – {formatShortDate(booking.end)}</span>
                </li>)}
              </ul>
            </section>
          )}
        </>}
    </div>
  </AdminCard>;
}
