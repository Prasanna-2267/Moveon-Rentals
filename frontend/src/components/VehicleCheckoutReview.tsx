import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, CreditCard, MapPin, Truck, UserRound, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { money } from '../services/admin';
import { checkoutButtonClass, checkoutDateLabel, type CheckoutSummary, type DemoProfile } from '../services/demoCheckout';

export function VehicleCheckoutReview({ summary, profile, onClose }: {
  summary: CheckoutSummary;
  profile: DemoProfile | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [paymentKey] = useState(() => crypto.randomUUID());
  useEffect(() => { dialog.current?.showModal(); }, []);
  const { vehicle, dates, rental, total } = summary;
  const profileState = { checkoutDates: dates };

  return <dialog ref={dialog} aria-labelledby="rental-review-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto rounded-3xl bg-surface p-0 text-on-surface shadow-2xl backdrop:bg-[#102b23]/70">
    <header className="flex items-start justify-between gap-4 bg-primary px-5 py-5 text-white sm:px-7">
      <div>
        <p className="mb-1 text-xs font-semibold text-lime-accent">Moveon Rentals</p>
        <h2 id="rental-review-title" className="font-headline text-xl font-semibold sm:text-2xl">Review your booking</h2>
      </div>
      <button type="button" autoFocus aria-label="Close booking review" onClick={onClose}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
        <X size={19} aria-hidden="true" />
      </button>
    </header>
    <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,.85fr)] sm:gap-5 sm:p-6">
      <div className="space-y-4">
        <section aria-label="Selected vehicle" className="overflow-hidden rounded-2xl border border-outline-variant">
          {vehicle.photo
            ? <img src={vehicle.photo} alt={vehicle.title} className="h-32 w-full object-cover sm:h-40" />
            : <div className="grid h-24 place-items-center bg-surface-container text-primary"><Truck size={36} aria-hidden="true" /></div>}
          <div className="p-4">
            <h3 className="font-headline text-base font-semibold text-primary">{vehicle.title}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-on-surface-variant">
              <MapPin size={14} aria-hidden="true" /> {vehicle.city} · {vehicle.type}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3 text-sm">
              <span className="flex items-center gap-2">
                <CalendarDays size={16} className="shrink-0 text-primary" aria-hidden="true" />
                {checkoutDateLabel(dates.start)} – {checkoutDateLabel(dates.end)}
              </span>
              <button type="button" onClick={onClose} className="font-semibold text-primary underline underline-offset-4">Edit dates</button>
            </div>
          </div>
        </section>
        <section className="rounded-2xl border border-outline-variant p-4">
          <h3 className="flex items-center gap-2 font-semibold text-primary"><UserRound size={17} aria-hidden="true" /> Booking contact</h3>
          {profile ? <div className="mt-2 break-words text-sm text-on-surface-variant">
            <p className="font-semibold text-on-surface">{profile.name}</p>
            <p>{profile.email}</p><p>{profile.phone}</p>
            <Link to="/login" state={profileState} className="mt-2 inline-block font-semibold text-primary underline underline-offset-4">Switch account</Link>
          </div> : <>
            <p className="mt-2 text-sm text-on-surface-variant">Sign in or create an account to add your booking contact.</p>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold text-primary">
              <Link to="/login" state={profileState} className="underline underline-offset-4">Sign in</Link>
              <Link to="/register" state={profileState} className="underline underline-offset-4">Sign up</Link>
            </div>
          </>}
        </section>
      </div>
      <section className="self-start rounded-2xl bg-surface-low p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-headline text-base font-semibold text-primary">
          <CreditCard size={18} aria-hidden="true" /> Price summary
        </h3>
        <dl className="mt-4 space-y-3 text-sm tabular-nums">
          <div className="flex justify-between gap-2"><dt className="capitalize">{dates.period} rental</dt><dd>{rental == null ? 'On request' : money(rental)}</dd></div>
          <div className="flex justify-between gap-2 border-t border-outline-variant pt-3 font-semibold text-primary">
            <dt>Estimated total</dt><dd>{total == null ? 'On request' : money(total)}</dd>
          </div>
        </dl>
        {total == null ? <Link to="/contact" className={checkoutButtonClass + ' mt-5 w-full'}>Request a quote</Link>
          : profile ? <Link to="/checkout/demo" state={{ summary, paymentKey }} className={checkoutButtonClass + ' mt-5 w-full'}>Pay and confirm <ArrowRight size={16} aria-hidden="true" /></Link>
            : <Link to="/login" state={profileState} className={checkoutButtonClass + ' mt-5 w-full'}>Sign in to continue <ArrowRight size={16} aria-hidden="true" /></Link>}
      </section>
    </div>
  </dialog>;
}
