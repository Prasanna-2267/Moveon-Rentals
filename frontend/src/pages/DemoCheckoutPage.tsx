import { useRef, useState, type ReactNode } from 'react';
import { CreditCard, ShieldCheck } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { RentalReceipt } from '../components/RentalReceipt';
import { money } from '../services/admin';
import {
  checkoutButtonClass, checkoutDateLabel, checkoutVehiclePath, confirmTestCheckout, demoReceiptPath, readDemoProfile,
  type CheckoutSummary, type DemoProfile,
} from '../services/demoCheckout';
import { useDemoRentals } from '../services/useDemoRentals';

function CheckoutLayout({ children }: { children: ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-surface-low px-4 py-8">
    <section className="w-full max-w-lg overflow-hidden rounded-3xl border border-outline-variant bg-white text-on-surface shadow-sm">
      <header className="flex items-center justify-between gap-4 border-b border-outline-variant px-5 py-4 sm:px-7">
        <Link to="/" className="font-headline text-lg font-semibold text-primary">Moveon Rentals</Link>
        <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary">Test mode</span>
      </header>
      <div className="p-5 sm:p-7">{children}</div>
    </section>
  </main>;
}

export function DemoCheckoutPage() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const paid = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [key] = useState(() => state?.paymentKey ?? crypto.randomUUID());
  const summary = state?.summary as CheckoutSummary | undefined;
  const profile = readDemoProfile();
  const [error, setError] = useState('');
  if (!summary || summary.total == null || !profile) return <Navigate to="/browse" replace />;
  const { dates, vehicle, total } = summary;

  async function simulatePayment(contact: DemoProfile, booking: CheckoutSummary) {
    if (paid.current) return;
    paid.current = true;
    setSubmitting(true);
    setError('');
    try {
      const receipt = await confirmTestCheckout(contact, booking, key);
      navigate(demoReceiptPath(receipt.reference), { replace: true });
    } catch (failure) {
      paid.current = false;
      setError((failure as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return <CheckoutLayout>
    <div className="mb-4 grid size-11 place-items-center rounded-xl bg-primary-container text-primary">
      <CreditCard size={22} aria-hidden="true" />
    </div>
    <h1 className="font-headline text-2xl font-semibold text-primary">
      Razorpay payment preview
    </h1>
    <dl className="my-5 grid gap-3 rounded-2xl bg-surface-low p-4 text-sm">
      <div><dt className="text-on-surface-variant">Vehicle</dt><dd className="font-semibold">{vehicle.title} · {vehicle.city}</dd></div>
      <div><dt className="text-on-surface-variant">Rental dates</dt><dd>{checkoutDateLabel(dates.start)} – {checkoutDateLabel(dates.end)}</dd></div>
      <div className="flex justify-between gap-3 border-t border-outline-variant pt-3 font-semibold text-primary"><dt>Demo total</dt><dd>{money(total)}</dd></div>
    </dl>
    {error && <p className="mb-3 text-sm text-rose-700" role="alert">{error}</p>}
    <button type="button" disabled={submitting} onClick={() => void simulatePayment(profile, summary)} className={checkoutButtonClass + ' w-full'}>
      <ShieldCheck size={17} aria-hidden="true" /> {submitting ? 'Confirming booking…' : 'Simulate payment'}
    </button>
    <Link to={checkoutVehiclePath(dates)} state={{ reviewDates: dates }}
      className="mt-4 flex justify-center text-sm font-semibold text-primary underline underline-offset-4">Back to booking review</Link>
  </CheckoutLayout>;
}

export function DemoReceiptPage() {
  const [params] = useSearchParams();
  const profile = readDemoProfile();
  const reference = params.get('ref');
  const result = useDemoRentals(profile?.email);
  if (!profile) return <Navigate to="/login" replace />;
  if (!result) return <CheckoutLayout><p role="status">Loading receipt…</p></CheckoutLayout>;
  if (result.error) return <CheckoutLayout><p role="alert">{result.error}</p></CheckoutLayout>;
  const rental = result.records?.find((row) => row.reference === reference);
  return rental ? <RentalReceipt rental={rental} profile={profile} /> : <Navigate to="/my-rentals" replace />;
}
