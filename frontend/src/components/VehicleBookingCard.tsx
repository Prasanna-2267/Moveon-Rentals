import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CalendarDays, ChevronDown } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { today } from '../../../shared/enquiries';
import { rentalUnits, type RentalPeriod } from '../../../shared/rentalPricing';
import { money } from '../services/admin';
import type { Rental } from '../services/catalogue';
import { checkCheckoutAvailability, loadBlockedDates, readDemoProfile, type CheckoutDates, type CheckoutSummary } from '../services/demoCheckout';
import { AdminDatePicker } from './admin/AdminDatePicker';
import { VehicleCheckoutReview } from './VehicleCheckoutReview';

const control = 'block h-11 w-full min-w-0 rounded-lg border border-outline-variant bg-white px-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';
const primaryButton = 'flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const units = { daily: 'day', weekly: 'week', monthly: 'month', event: 'event' };
const periodNames = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', event: 'Event' };

export function VehicleBookingCard({ vehicle, preview }: { vehicle: Rental; preview: boolean }) {
  const { state } = useLocation();
  const draft = state?.reviewDates as CheckoutDates | undefined;
  const returning = !preview && draft?.vehicleId === vehicle.id && vehicle.rentalRates.some((rate) => rate.period === draft.period);
  const [period, setPeriod] = useState<RentalPeriod>(returning ? draft.period : vehicle.rentalRates[0]?.period ?? 'daily');
  const [start, setStart] = useState(returning ? draft.start : '');
  const [end, setEnd] = useState(returning ? draft.end : '');
  const [dateError, setDateError] = useState('');
  const [showReview, setShowReview] = useState(returning);
  const [confirmedQuote, setConfirmedQuote] = useState<CheckoutSummary>();
  const [checking, setChecking] = useState(false);
  const [blocked, setBlocked] = useState<Awaited<ReturnType<typeof loadBlockedDates>>>();
  const startInput = useRef<HTMLButtonElement>(null);
  const endInput = useRef<HTMLButtonElement>(null);
  const dateFieldsId = useId();
  const rate = vehicle.rentalRates.find((item) => item.period === period);
  const currentDate = today();
  const minStart = vehicle.availableFromDate > currentDate ? vehicle.availableFromDate : currentDate;
  const days = start && end && start >= minStart && end >= start
    ? (Date.parse(end) - Date.parse(start)) / 86400000 + 1 : 0;
  const maximum = Math.min(vehicle.maxRentalDays ?? 3660, 3660);
  const validRange = days >= vehicle.minRentalDays && days <= maximum;
  const chargedUnits = validRange ? rentalUnits(days, period, vehicle.monthDays) : 0;
  const rental = rate?.paise != null && chargedUnits ? rate.paise * chargedUnits : null;
  const deposit = 0;
  const total = rental == null ? null : rental + deposit;

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    const refresh = () => {
      void loadBlockedDates(vehicle.id, controller.signal)
        .then((data) => { if (!controller.signal.aborted) setBlocked(data); })
        .catch(() => { /* Checkout still checks availability before review and confirmation. */ });
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => { controller.abort(); window.removeEventListener('focus', refresh); };
  }, [vehicle.id, preview]);

  function overlapsReservation(first: string, last: string) {
    if (!blocked) return false;
    if (blocked.overdue) return true;
    const buffer = blocked.bufferDays * 86400000;
    const from = Date.parse(first) - buffer;
    const through = Date.parse(last) + buffer;
    return blocked.days.some((day) => {
      const timestamp = Date.parse(day);
      return timestamp >= from && timestamp <= through;
    });
  }

  async function reviewBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking) return;
    if (!start || !end) {
      setDateError(!start ? 'Select a start date.' : 'Select an end date.');
      (start ? endInput : startInput).current?.focus();
      return;
    }
    if (!validRange) {
      setDateError(days < vehicle.minRentalDays
        ? `Minimum rental is ${vehicle.minRentalDays} ${vehicle.minRentalDays === 1 ? 'day' : 'days'}.`
        : `Maximum rental is ${maximum} days.`);
      return;
    }
    setChecking(true);
    setDateError('');
    try {
      const quote = await checkCheckoutAvailability({ vehicleId: vehicle.id, start, end, period });
      setConfirmedQuote(quote);
      setShowReview(true);
    } catch (error) {
      setDateError((error as Error).message);
    } finally {
      setChecking(false);
    }
  }

  return (
    <aside id="enquiry" aria-label="Rental request" className="min-w-0 scroll-mt-24 rounded-2xl border border-outline-variant bg-white p-4 shadow-sm sm:p-5 lg:sticky lg:top-24">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-headline text-title-lg text-primary">Request this vehicle</h2>
          <p className="mt-1 text-sm text-on-surface-variant">{vehicle.availableFrom}</p>
        </div>
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-low text-primary">
          <CalendarDays size={20} />
        </span>
      </div>
      {preview ? (
        <p className="rounded-lg bg-surface-low px-3 py-3 text-sm font-medium text-primary">{vehicle.headline}</p>
      ) : (
        <>
          <form className="space-y-4" onSubmit={reviewBooking}>
            <fieldset disabled={checking} className="space-y-4">
            {vehicle.rentalRates.length > 1 && (
              <label className="block space-y-1.5 text-label-sm font-medium">
                <span>Rental period</span>
                <span className="relative block">
                  <select name="period" className={control + ' appearance-none pr-8'} value={period}
                    onChange={(event) => setPeriod(event.target.value as RentalPeriod)}>
                    {vehicle.rentalRates.map(({ period, paise }) => (
                      <option key={period} value={period}>{periodNames[period]} · {paise == null ? 'On request' : money(paise)}</option>
                    ))}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-2.5 top-3.5 text-primary" />
                </span>
              </label>
            )}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2.5 [&_[data-date-control]]:h-11">
              <div className="min-w-0 space-y-1.5 text-label-sm font-medium">
                <label className="block" htmlFor={dateFieldsId + '-start'}>Start date</label>
                <AdminDatePicker id={dateFieldsId + '-start'} name="start" ariaLabel="Start date"
                  triggerRef={startInput} variant="listing" todayDate={currentDate} minDate={minStart} value={start}
                  isDateDisabled={(day) => overlapsReservation(day, day)}
                  invalid={Boolean(dateError && !start)} describedBy={dateError ? dateFieldsId + '-error' : undefined}
                  onChange={(date) => {
                    setStart(date);
                    if (end && date > end) setEnd('');
                    setDateError('');
                  }} />
              </div>
              <div className="min-w-0 space-y-1.5 text-label-sm font-medium">
                <label className="block" htmlFor={dateFieldsId + '-end'}>End date</label>
                <AdminDatePicker id={dateFieldsId + '-end'} name="end" ariaLabel="End date"
                  triggerRef={endInput} variant="listing" todayDate={currentDate} minDate={start || minStart} value={end}
                  isDateDisabled={(day) => overlapsReservation(start || day, day)}
                  invalid={Boolean(dateError && start && !validRange)} describedBy={dateError ? dateFieldsId + '-error' : undefined}
                  onChange={(date) => { setEnd(date); setDateError(''); }} />
              </div>
            </div>
            <dl aria-label="Price breakdown" aria-live="polite" className="space-y-2 rounded-xl bg-surface-low p-3 text-sm tabular-nums">
              <div className="flex justify-between gap-2">
                <dt className="text-on-surface-variant">{rental == null ? 'Rental rate' : `${chargedUnits} ${units[period]}${chargedUnits === 1 ? '' : 's'} × ${money(rate?.paise ?? null)}`}</dt>
                <dd className="shrink-0 font-medium">{rental != null ? money(rental) : rate?.paise != null ? `${money(rate.paise)}/${units[period]}` : 'On request'}</dd>
              </div>
              <div className="flex justify-between gap-2 border-t border-outline-variant pt-2.5 font-semibold text-primary">
                <dt>Estimated total</dt><dd className="shrink-0">{total != null ? money(total) : rate?.paise == null ? 'On request' : 'Select dates'}</dd>
              </div>
            </dl>
            {dateError && <p id={dateFieldsId + '-error'} role="alert" className="text-sm text-rose-700">{dateError}</p>}
            {rate ? <button type="submit" className={primaryButton}>{checking ? 'Checking availability…' : 'Continue with dates'} <ArrowRight size={16} aria-hidden="true" /></button>
              : <p className="text-sm text-on-surface-variant">This vehicle has no rental prices available.</p>}
            </fieldset>
            <p className="text-center text-xs leading-relaxed text-on-surface-variant">Review your dates and price before checkout.</p>
          </form>
          {showReview && validRange && rate && (
            <VehicleCheckoutReview
              summary={confirmedQuote ?? {
                dates: { vehicleId: vehicle.id, start, end, period },
                vehicle: { title: vehicle.title, city: vehicle.city, type: vehicle.type, photo: vehicle.gallery[0]?.src },
                rental, deposit, total,
              }}
              profile={readDemoProfile()}
              onClose={() => {
                setShowReview(false);
                requestAnimationFrame(() => startInput.current?.focus());
              }}
            />
          )}
        </>
      )}
    </aside>
  );
}
