import { useRef, useState, type FormEvent } from 'react';
import { AdminDatePicker } from './admin/AdminDatePicker';
import { money } from '../services/admin';
import { checkoutButtonClass, checkoutDateLabel, quoteRentalExtension, startRentalExtension, type DemoRental } from '../services/demoCheckout';

export function RentalExtension({ email, rental }: { email: string; rental: DemoRental }) {
  const [open, setOpen] = useState(false);
  const [end, setEnd] = useState('');
  const [quote, setQuote] = useState<Awaited<ReturnType<typeof quoteRentalExtension>>>();
  const [started, setStarted] = useState<{ rental: DemoRental; basedOn: DemoRental; end: string }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const currentEnd = rental.summary.dates.end;
  const pending = rental.pendingExtension || (started?.basedOn === rental ? started.rental.pendingExtension : null);
  const confirmedEnd = started?.rental.summary.dates.end;
  const confirmed = Boolean(started && started.end === end && (currentEnd >= end || (confirmedEnd && confirmedEnd >= end)));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    if (end <= currentEnd) {
      setError('Choose a date after your current end date.');
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (!quote) {
        setQuote(await quoteRentalExtension(email, rental.reference, end));
      } else {
        setStarted({ rental: await startRentalExtension(email, rental.reference, quote), basedOn: rental, end: quote.end });
        setQuote(undefined);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to extend this rental.');
      setQuote(undefined);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (confirmed) return <p role="status" className="w-full border-t border-outline-variant pt-3 text-sm text-primary">
    Rental extended through {checkoutDateLabel(end)}.
  </p>;
  if (pending) return <section className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-3">
    <div className="text-sm">
      <p className="font-semibold text-primary">Extension payment pending</p>
      <p className="text-on-surface-variant">Through {checkoutDateLabel(pending.end)} · {money(pending.amount)}</p>
    </div>
    <a href={pending.url} target="_blank" rel="noreferrer" className={checkoutButtonClass}>Pay with Razorpay</a>
  </section>;
  return <section className="w-full border-t border-outline-variant pt-3">
    <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}
      disabled={busy} className="text-sm font-semibold text-primary hover:underline">
      {open ? 'Close extension' : 'Extend rental'}
    </button>
    {open && <form onSubmit={(event) => void submit(event)} className="mt-3 grid max-w-md gap-3">
      <p className="text-sm text-on-surface-variant">Your rental currently ends on {checkoutDateLabel(currentEnd)}.</p>
      <div className="grid gap-1.5 text-sm font-semibold text-primary">
        New end date
        <AdminDatePicker variant="listing" ariaLabel="New end date" minDate={currentEnd} value={end} disabled={busy}
          onChange={(value) => { setEnd(value); setQuote(undefined); setError(''); }} />
      </div>
      {quote && <dl className="grid gap-2 rounded-xl bg-surface-low p-3 text-sm">
        <div className="flex justify-between gap-2"><dt>Current rental</dt><dd>{money(quote.currentRent)}</dd></div>
        <div className="flex justify-between gap-2"><dt>Extended rental</dt><dd>{money(quote.newRent)}</dd></div>
        <div className="flex justify-between gap-2 font-semibold text-primary"><dt>Additional rent</dt><dd>{money(quote.amount)}</dd></div>
      </dl>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={busy || !end} className={checkoutButtonClass + ' justify-self-start'}>
        {busy ? 'Checking…' : !quote ? 'Review price' : quote.amount > 0 ? 'Continue to payment' : 'Confirm extension'}
      </button>
    </form>}
  </section>;
}
