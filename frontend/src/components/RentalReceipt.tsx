import { ArrowRight, CalendarDays, Check, CreditCard, MapPin, Truck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { money } from '../services/admin';
import { checkoutButtonClass, checkoutDateLabel, type DemoRental, type DemoProfile } from '../services/demoCheckout';
import { cancellationLabel } from '../services/bookingCancellation';
import { RentalAgreementButton } from './RentalAgreementButton';

export function RentalReceipt({ rental, profile }: { rental: DemoRental; profile: DemoProfile }) {
  const { reference, summary, status, cancellation, agreement, handedOverAt, returnedAt } = rental;
  const cancelled = status === 'cancelled';
  const rentalEvent = status === 'completed' ? returnedAt : status === 'active' ? handedOverAt : null;
  const { vehicle, dates, total } = summary;

  return <main className="min-h-screen bg-surface-low px-4 py-7 sm:py-12">
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <Link to="/" className="font-headline text-lg font-semibold text-primary">Moveon Rentals</Link>
        <span className="rounded-full border border-primary/20 px-3 py-1 text-xs font-semibold text-primary">Test mode</span>
      </div>
      <section className="overflow-hidden rounded-3xl border border-outline-variant bg-white shadow-sm">
        <header className={`flex flex-col gap-5 px-5 py-7 text-white sm:flex-row sm:items-center sm:justify-between sm:px-8 ${cancelled ? 'bg-rose-900' : 'bg-primary'}`}>
          <div className="flex items-center gap-4">
            <span className={`grid size-12 shrink-0 place-items-center rounded-full ${cancelled ? 'bg-white/15' : 'bg-lime-accent text-primary'}`}>
              {cancelled ? <X size={25} aria-hidden="true" /> : <Check size={25} aria-hidden="true" />}
            </span>
            <div>
              <h1 className="font-headline text-xl font-semibold leading-tight sm:text-3xl">
                {cancelled ? cancellationLabel(cancellation?.by) : status === 'completed' ? 'Truck returned'
                  : status === 'active' ? 'Truck handed over' : 'Demo booking confirmed'}
              </h1>
              <p className="mt-1 text-sm text-white/85">
                {cancelled ? cancellation?.date && checkoutDateLabel(cancellation.date)
                  : rentalEvent ? new Date(rentalEvent).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
                    : 'Your rental receipt is ready.'}
              </p>
            </div>
          </div>
          <div className="self-start rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 sm:self-auto">
            <p className="text-xs text-white/80">Booking reference</p>
            <p className="mt-0.5 font-mono text-sm font-semibold">{reference}</p>
          </div>
        </header>

        <div className="grid gap-5 p-4 sm:p-7 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <section className="overflow-hidden rounded-2xl border border-outline-variant" aria-label="Rental details">
              {vehicle.photo
                ? <img src={vehicle.photo} alt={vehicle.title} className="h-36 w-full object-cover sm:h-44" />
                : <div className="grid h-28 place-items-center bg-surface-container text-primary"><Truck size={34} aria-hidden="true" /></div>}
              <div className="p-4 sm:p-5">
                <h2 className="font-headline text-lg font-semibold text-primary">{vehicle.title}</h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-on-surface-variant">
                  <MapPin size={15} aria-hidden="true" />{vehicle.city} · {vehicle.type}
                </p>
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-outline-variant pt-4 text-sm">
                  {[['Rental start', dates.start], ['Rental end', dates.end]].map(([label, date]) => (
                    <div key={label}>
                      <dt className="flex items-center gap-1.5 text-xs text-on-surface-variant"><CalendarDays size={14} aria-hidden="true" /> {label}</dt>
                      <dd className="mt-1 font-semibold">{checkoutDateLabel(date)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
            <section className="rounded-2xl border border-outline-variant px-4 py-3 sm:px-5">
              <h2 className="text-xs font-semibold text-on-surface-variant">Booked by</h2>
              <p className="mt-1 break-words text-sm font-semibold">{profile.name}</p>
              <p className="break-words text-sm text-on-surface-variant">{profile.email}</p>
            </section>
            {agreement && <section className="rounded-2xl border border-outline-variant p-4">
              <h2 className="mb-1 text-sm font-semibold text-on-surface">Rental agreement</h2>
              <RentalAgreementButton email={profile.email} reference={reference} />
            </section>}
            {cancellation?.note && <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <h2 className="font-semibold">Cancellation details</h2>
              <p className="mt-1 break-words">{cancellation.note}</p>
            </section>}
          </div>
          <section className="self-start rounded-2xl border border-outline-variant bg-surface-low p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-headline text-lg font-semibold text-primary"><CreditCard size={19} aria-hidden="true" /> Payment breakdown</h2>
            <dl className="mt-4 space-y-3 text-sm tabular-nums">
              <div className="flex justify-between gap-3"><dt className="capitalize">{dates.period} rental</dt><dd>{money(summary.rental)}</dd></div>
              <div className="flex justify-between gap-3 border-t border-outline-variant pt-3 font-semibold text-primary">
                <dt>Total paid in test mode</dt><dd>{money(total)}</dd>
              </div>
              {cancellation && <>
                <div className="flex justify-between gap-3"><dt>Cancellation fee</dt><dd>{money(cancellation.fee)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Refunded</dt><dd>{money(cancellation.refunded)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Refund pending</dt><dd>{money(cancellation.refundPending)}</dd></div>
                {cancellation.balanceDue > 0 && <div className="flex justify-between gap-3"><dt>Balance due</dt><dd>{money(cancellation.balanceDue)}</dd></div>}
              </>}
            </dl>
          </section>
        </div>

        <div className="flex flex-col gap-3 border-t border-outline-variant px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <p className="text-sm text-on-surface-variant">Find this booking and your payment history in My Rentals.</p>
          <Link to="/my-rentals" className={checkoutButtonClass + ' shrink-0'}>
            Go to My Rentals <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  </main>;
}
