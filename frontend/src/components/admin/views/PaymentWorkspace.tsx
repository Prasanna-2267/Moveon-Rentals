import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { PlusCircle, Wallet } from 'lucide-react';
import { today } from '../../../../../shared/enquiries';
import { human, money } from '../../../services/admin';
import { paymentBookings, recordPayment, type PaymentBooking, type PaymentEntity, type PaymentKind } from '../../../services/financePayments';
import type { Filters } from '../../../services/operations';
import { AdminSelect } from '../AdminSelect';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import { AdminSegmentedTabs } from '../ui/AdminSegmentedTabs';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS } from '../ui/tokens';

const ENTITY_TABS = [
  { id: 'customer_id', label: 'Customer', name: 'customer' },
  { id: 'owner_id', label: 'Truck owner', name: 'owner_name' },
  { id: 'listing_id', label: 'Vehicle', name: 'title' },
] as const;
const OWNER_KINDS = [
  { id: 'owner_remittance', label: 'Received from owner' },
  { id: 'payout', label: 'Paid to owner' },
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0 grid gap-1.5"><span className={ADMIN_LABEL_CLASS}>{label}</span>{children}</div>;
}

function PaymentDetails({ booking, onSaved, onBusyChange }: {
  booking: PaymentBooking;
  onSaved: (reference?: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [kind, setKind] = useState<PaymentKind>('owner_remittance');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<Parameters<typeof recordPayment>[1]>();
  const lock = useRef(false);
  const limit = kind === 'payout' ? booking.payable : booking.ownerReceivable;
  const blocked = kind === 'payout' && !booking.eligible
    ? 'This booking is not eligible for an owner payout.'
    : booking.collectorReview
      ? 'Review earlier payment collectors on this booking before settling.'
      : limit <= 0 ? 'No amount is due for this transaction.' : '';
  const payer = kind === 'payout' ? 'Moveon' : booking.owner_name;
  const recipient = kind === 'payout' ? booking.owner_name : 'Moveon';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || blocked) return;
    setError('');
    if (!review) {
      const fields = new FormData(event.currentTarget);
      const get = (name: string) => String(fields.get(name) ?? '').trim();
      const amount = get('amount');
      const paise = Math.round(Number(amount) * 100);
      if (!/^\d+(\.\d{1,2})?$/.test(amount) || paise < 1 || paise > limit) {
        setError('Enter a positive amount up to ' + money(limit) + '.');
        return;
      }
      const transaction = get('transaction');
      const reason = get('reason');
      if (!transaction || !reason) {
        setError('Enter a reference and a short reason.');
        return;
      }
      setReview({ key: crypto.randomUUID(), kind, amount, date: get('date'), method: get('method'), transaction, reason });
      return;
    }
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    try {
      const result = await recordPayment(booking, review);
      onSaved(result.reference);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid min-w-0 grid-cols-1 gap-4">
      <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-slate-700">
        <p className="font-semibold text-blue-900">{booking.reference} · {booking.title}</p>
        <p className="mt-1">{booking.customer} · {booking.owner_name} · {human(booking.status)}</p>
      </div>
      <fieldset disabled={busy} className={review ? 'hidden' : 'grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2'}>
        <Field label="Transaction type">
          <AdminSelect ariaLabel="Transaction type" value={kind} onChange={(value) => { setKind(value as PaymentKind); setError(''); }}
            options={OWNER_KINDS} />
        </Field>
        <label className={ADMIN_LABEL_CLASS}>Amount (₹) · Due {money(limit)}
          <input className={ADMIN_INPUT_CLASS} name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" required />
        </label>
        <label className={ADMIN_LABEL_CLASS}>Payment date
          <input className={ADMIN_INPUT_CLASS} name="date" type="date" defaultValue={today()} max={today()} required />
        </label>
        <label className={ADMIN_LABEL_CLASS}>Payment method
          <select className={ADMIN_INPUT_CLASS} name="method" defaultValue="UPI"><option>UPI</option><option>Bank transfer</option><option>Cash</option><option>Cheque</option><option>Card</option></select>
        </label>
        <label className={ADMIN_LABEL_CLASS}>Transaction or receipt reference
          <input className={ADMIN_INPUT_CLASS} name="transaction" required maxLength={120} />
        </label>
        <label className={ADMIN_LABEL_CLASS + ' sm:col-span-2'}>Reason
          <input className={ADMIN_INPUT_CLASS} name="reason" required maxLength={240} />
        </label>
      </fieldset>
      {review && (
        <div className="grid gap-1 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">{money(Math.round(Number(review.amount) * 100))} · {human(review.kind)}</p>
          <p>{payer} → {recipient}</p>
          <p>{review.method} · {review.date} · {review.transaction}</p>
          <p>{review.reason}</p>
          <p>Remaining after payment {money(Math.max(0, limit - Math.round(Number(review.amount) * 100)))}</p>
        </div>
      )}
      {(blocked || error) && <p role="alert" className="text-sm text-red-700">{error || blocked}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {review && <AdminButton disabled={busy} onClick={() => { setReview(undefined); setError(''); }}>Edit payment</AdminButton>}
        <AdminButton type="submit" variant="primary" loading={busy} disabled={!!blocked}>
          {review ? 'Save payment' : 'Review payment'}
        </AdminButton>
      </div>
    </form>
  );
}

export function PaymentWorkspace({ filters, onFilter, onRecorded, onLedgerEntry }: {
  filters: Filters;
  onFilter: (filters: Filters) => void;
  onRecorded: (reference?: string) => void;
  onLedgerEntry: (id: string) => Promise<void>;
}) {
  const city = filters.city ?? '';
  const entity = ENTITY_TABS.find(({ id }) => id === filters.financeBy) ?? ENTITY_TABS[0];
  const selected = filters[entity.id] ?? '';
  const [lookup, setLookup] = useState<{ rows: PaymentBooking[]; error?: string }>();
  const [retry, setRetry] = useState(0);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openingLedger, setOpeningLedger] = useState(false);
  const [ledgerError, setLedgerError] = useState('');
  const [bookingId, setBookingId] = useState('');

  useEffect(() => {
    let live = true;
    paymentBookings(city)
      .then((rows) => { if (live) setLookup({ rows }); })
      .catch((error: Error) => { if (live) setLookup({ rows: [], error: error.message }); });
    return () => { live = false; };
  }, [city, retry]);

  const rows = lookup?.rows ?? [];
  const entities = new Map(rows.map((row) => [row[entity.id], row[entity.name]]));
  const entityOptions = [...entities].filter(([id, name]) => !!id && !!name)
    .sort((a, b) => a[1].localeCompare(b[1])).map(([id, label]) => ({ id, label }));
  const candidateBookings = rows.filter((row) => row[entity.id] === selected);
  const booking = candidateBookings.find((row) => row.id === bookingId)
    ?? (candidateBookings.length === 1 ? candidateBookings[0] : undefined);

  async function openLedger(id: string) {
    setOpeningLedger(true);
    setLedgerError('');
    try {
      await onLedgerEntry(id);
    } catch (error) {
      setLedgerError(error instanceof Error ? error.message : 'Unable to open the ledger entry form.');
    } finally {
      setOpeningLedger(false);
    }
  }

  function scope(next: PaymentEntity, value = '') {
    const updated: Filters = { ...filters, financeBy: next, page: '0' };
    for (const tab of ENTITY_TABS) delete updated[tab.id];
    if (value) updated[next] = value;
    onFilter(updated);
  }

  return (
    <AdminCard title="Payment workspace" icon={<Wallet className="h-4 w-4" />} padding="sm">
      <div className="grid min-w-0 grid-cols-1 gap-3">
        <p className="text-sm text-slate-600">Customer payments appear in payment records after Razorpay verifies them.</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <AdminSegmentedTabs items={[...ENTITY_TABS]} value={entity.id} ariaLabel="View payments by"
            onChange={(id) => { if (!busy) scope(id as PaymentEntity); }} />
          <AdminSelect className="w-full min-w-0 sm:w-72" ariaLabel={entity.label}
            value={selected} disabled={busy || !lookup || !!lookup.error || !entityOptions.length}
            options={[{ id: '', label: 'All ' + entity.label.toLowerCase() + ' records' }, ...entityOptions]}
            onChange={(id) => scope(entity.id, id)} />
          <AdminButton variant="primary" disabled={busy || candidateBookings.length === 0} icon={<PlusCircle className="w-4 h-4" />}
            onClick={() => setRecording((current) => !current)}>
            {recording ? 'Close ledger controls' : 'Manage booking ledger'}
          </AdminButton>
        </div>
        {!lookup && <p role="status" className="text-sm text-slate-500">Loading payment bookings…</p>}
        {lookup?.error && <p role="alert" className="text-sm text-red-700">{lookup.error}{' '}
          <AdminButton size="xs" onClick={() => { setLookup(undefined); setRetry((n) => n + 1); }}>Retry</AdminButton>
        </p>}
        {lookup && !lookup.error && entityOptions.length === 0 && (
          <p className="text-sm text-slate-500">No eligible bookings in this location.</p>
        )}
        {recording && candidateBookings.length > 0 && (
          <div className="grid min-w-0 max-w-3xl grid-cols-1 gap-4 border-t border-slate-200 pt-4">
            <Field label="Booking">
              <AdminSelect ariaLabel="Booking" value={booking?.id || ''} disabled={busy}
                options={[{ id: '', label: 'Select booking' }, ...candidateBookings.map((row) => ({
                  id: row.id, label: [row.reference, row.title, row.customer, row.city].join(' · '),
                }))]}
                onChange={setBookingId} />
            </Field>
            {booking && <>
              {entity.id !== 'customer_id' && <PaymentDetails key={booking.id} booking={booking} onBusyChange={setBusy}
                onSaved={(reference) => { setRecording(false); setLookup(undefined); setRetry((n) => n + 1); onRecorded(reference); }} />}
              <div>
                <AdminButton size="sm" variant="outline" disabled={busy} loading={openingLedger}
                  onClick={() => void openLedger(booking.id)}>Open full ledger form</AdminButton>
                {ledgerError && <p role="alert" className="mt-2 text-sm text-rose-700">{ledgerError}</p>}
              </div>
            </>}
          </div>
        )}
      </div>
    </AdminCard>
  );
}
