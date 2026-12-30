import { ArrowRight, CalendarDays, CreditCard, Truck } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { today } from '../../../shared/enquiries';
import { Footer } from '../components/Footer';
import { Navbar } from '../components/Navbar';
import { RentalAgreementButton } from '../components/RentalAgreementButton';
import { RentalExtension } from '../components/RentalExtension';
import { money } from '../services/admin';
import { cancellationLabel } from '../services/bookingCancellation';
import { checkoutDateLabel, clearDemoProfile, demoReceiptPath, readDemoProfile } from '../services/demoCheckout';
import { useDemoRentals } from '../services/useDemoRentals';

const views = [
  { id: 'current', label: 'Current & upcoming' },
  { id: 'past', label: 'Previous rentals' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'payments', label: 'Payments' },
] as const;

export function MyRentalsPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const profile = readDemoProfile();
  const result = useDemoRentals(profile?.email);
  if (!profile) return <Navigate to="/login" replace />;
  const view = views.find(({ id }) => id === params.get('view'))?.id ?? 'current';
  const records = result?.records ?? [];
  const date = today();
  const rentals = view === 'payments' ? records : records.filter(({ summary, status }) => {
    if (view === 'cancelled') return status === 'cancelled';
    const past = status === 'cancelled' || status === 'completed' || (status !== 'active' && summary.dates.end < date);
    return view === 'past' ? past : !past;
  });
  const empty = view === 'past' ? 'No previous rentals' : view === 'cancelled' ? 'No cancelled rentals'
    : view === 'payments' ? 'No payments yet' : 'No current or upcoming rentals';

  return <div className="min-h-screen bg-surface-low">
    <Navbar activeSection="rentals" />
    <main className="mx-auto min-h-[60vh] max-w-5xl px-4 py-7 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-2xl font-semibold text-primary sm:text-3xl">My Rentals</h1>
          <p className="mt-1 break-all text-sm text-on-surface-variant">{profile.email}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary">Test mode</span>
          <button type="button" className="text-sm font-semibold text-primary underline underline-offset-4" onClick={() => {
            clearDemoProfile();
            navigate('/login', { replace: true });
          }}>Sign out</button>
        </div>
      </div>

      <nav aria-label="My Rentals sections" className="mb-4 flex flex-wrap gap-1.5 rounded-xl border border-outline-variant bg-white p-1.5">
        {views.map(({ id, label }) => <Link key={id} to={'?view=' + id} replace preventScrollReset aria-current={view === id ? 'page' : undefined}
          className={'rounded-lg px-3 py-2 text-sm font-semibold ' + (view === id ? 'bg-primary-container text-primary' : 'text-on-surface-variant hover:bg-surface-low')}>
          {label}
        </Link>)}
      </nav>

      {!result ? <p role="status" className="p-4 text-sm">Loading rentals…</p>
        : result.error ? <p role="alert" className="p-4 text-sm text-rose-700">{result.error}</p>
        : rentals.length ? <ul className="grid gap-3">
        {rentals.map((rental) => {
          const { reference, summary, paidAt, status, cancellation, agreement } = rental;
          return (
          <li key={reference} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-white p-4 sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              {view !== 'payments' && summary.vehicle.photo
                ? <img src={summary.vehicle.photo} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
                : <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-low text-primary">
                  {view === 'payments' ? <CreditCard size={20} aria-hidden="true" /> : <Truck size={20} aria-hidden="true" />}
                </span>}
              <div className="min-w-0">
                <h2 className="break-words font-semibold text-primary">{summary.vehicle.title}</h2>
                <p className="mt-1 text-xs text-on-surface-variant">
                  {view === 'payments'
                    ? new Date(paidAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
                    : <>{checkoutDateLabel(summary.dates.start)} – {checkoutDateLabel(summary.dates.end)}</>}
                  {' · '}{reference}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="font-semibold tabular-nums text-primary">{money(summary.total)}</span>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === 'cancelled'
                ? 'bg-rose-50 text-rose-800' : 'bg-primary-container text-primary'}`}>
                {status === 'cancelled' ? cancellationLabel(cancellation?.by)
                  : status === 'completed' ? 'Truck returned' : status === 'active' ? 'Truck handed over'
                    : view === 'payments' ? 'Test payment complete' : summary.dates.end < date ? 'Past rental'
                    : summary.dates.start > date ? 'Upcoming' : 'Current'}
              </span>
              {agreement && <RentalAgreementButton email={profile.email} reference={reference} />}
              <Link to={demoReceiptPath(reference)} aria-label={'View receipt ' + reference} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                View receipt <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            {cancellation && <div className="w-full space-y-1 border-t border-outline-variant pt-3 text-sm text-on-surface-variant">
              {cancellation.note && <p className="break-words">{cancellation.note}</p>}
              {cancellation.refundPending > 0 && <p>{money(cancellation.refundPending)} refund pending</p>}
              {cancellation.refunded > 0 && <p>{money(cancellation.refunded)} refunded</p>}
              {cancellation.balanceDue > 0 && <p>{money(cancellation.balanceDue)} balance due</p>}
            </div>}
            {view === 'current' && ['confirmed', 'active'].includes(status) &&
              <RentalExtension email={profile.email} rental={rental} />}
          </li>
          );
        })}
      </ul> : <section className="grid justify-items-center gap-2 rounded-2xl border border-outline-variant bg-white px-5 py-12 text-center">
        <span className="grid size-11 place-items-center rounded-xl bg-surface-low text-primary"><CalendarDays size={21} aria-hidden="true" /></span>
        <h2 className="font-headline text-base font-semibold text-primary">{empty}</h2>
        {view === 'current' && <Link to="/browse" className="mt-1 text-sm font-semibold text-primary underline underline-offset-4">Browse rentals</Link>}
      </section>}
    </main>
    <Footer />
  </div>;
}
