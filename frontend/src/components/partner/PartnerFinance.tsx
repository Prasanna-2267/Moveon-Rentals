import { useRef, useState, type FormEvent } from 'react';
import { FilePlus2, Wallet } from 'lucide-react';
import { money } from '../../services/admin';
import { cancellationLabel } from '../../services/bookingCancellation';
import { invoicePdf, partnerRequest, type PartnerBooking, type PartnerDashboard, type PartnerPayment } from '../../services/partner';
import { formatShortDate } from '../admin/adminUi';
import { AdminDatePicker } from '../admin/AdminDatePicker';
import { StatusBadge } from '../admin/StatusBadge';
import { AdminButton } from '../admin/ui/AdminButton';
import { AdminCard } from '../admin/ui/AdminCard';
import { AdminDataTable, type AdminColumn } from '../admin/ui/AdminDataTable';
import { AdminRecordPanel, AdminRecordTabs } from '../admin/ui/AdminRecordTabs';
import { ADMIN_INPUT_CLASS } from '../admin/ui/tokens';
import { PartnerError } from './PartnerControls';
import { PartnerInvoiceList } from './PartnerInvoiceList';

function paymentKind(kind: string) {
  if (kind === 'owner_remittance') return 'Remittance to Moveon';
  if (kind === 'cancellation_settlement') return 'Cancellation settlement';
  return 'Payout';
}

const paymentColumns: AdminColumn<PartnerPayment>[] = [
  { key: 'reference', header: 'Payment', render: (row) => <><strong className="block text-slate-900">{row.reference}</strong>{paymentKind(row.kind)}</> },
  { key: 'booking', header: 'Booking', render: (row) => <>{row.vehicle}<span className="block font-mono text-xs">{row.booking_reference}</span></> },
  { key: 'date', header: 'Date', render: (row) => formatShortDate(row.date) },
  { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  { key: 'amount', header: 'Amount', align: 'right', render: (row) => <strong>{money(row.amount)}</strong> },
];

const pendingColumns: AdminColumn<PartnerBooking>[] = [
  { key: 'booking', header: 'Booking & vehicle', render: (row) => <>
    <strong className="block text-slate-900">{row.reference}</strong>{row.vehicle}
  </> },
  { key: 'end', header: 'Rental end', render: (row) => formatShortDate(row.end) },
  { key: 'status', header: 'Payout status', render: (row) => <StatusBadge status={row.payout_status} /> },
  { key: 'paid', header: 'Paid to you', align: 'right', render: (row) => money(row.paid_out) },
  { key: 'pending', header: 'Outstanding', align: 'right', render: (row) =>
    <strong>{row.remaining === null ? 'Under review' : money(row.remaining)}</strong> },
];

export function PartnerFinance({ dashboard, onRefresh, onSessionLost }: {
  dashboard: PartnerDashboard;
  onRefresh: () => Promise<void>;
  onSessionLost: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState(dashboard.today);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const completed = dashboard.bookings.filter(({ status }) => status === 'completed');
  const blocked = new Set(dashboard.invoices.filter((invoice) => invoice.status !== 'rejected').map((invoice) => invoice.booking_id));
  const eligible = completed.filter(({ id }) => !blocked.has(id));
  const outstanding = dashboard.bookings.filter((row) => row.payout_status && row.payout_status !== 'settled');
  const cancelled = dashboard.bookings.filter((row) => row.status === 'cancelled');
  const paid = dashboard.bookings.reduce((sum, row) => sum + row.paid_out, 0);
  const pending = outstanding.filter(({ payout_status }) => payout_status === 'pending_payout')
    .reduce((sum, row) => sum + (row.remaining ?? 0), 0);
  const summary = [
    { label: 'Paid to you', amount: paid },
    { label: 'Pending from Moveon', amount: pending },
  ];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    setError('');
    if (!date || date > dashboard.today) { setError('Choose an invoice date on or before today.'); return; }
    const form = new FormData(event.currentTarget);
    const file = form.get('pdf');
    if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024 || !/\.pdf$/i.test(file.name)) {
      setError('Choose a PDF up to 5 MB.');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      await partnerRequest('invoices', {
        body: { booking: form.get('booking'), number: form.get('number'), amount: form.get('amount'), date, pdf: await invoicePdf(file) },
      });
      setShowForm(false);
      setSaved(true);
      await onRefresh();
    } catch (failure) {
      const requestError = failure as Error & { status?: number };
      if (requestError.status === 401 || requestError.status === 403) onSessionLost();
      else setError(requestError.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <>
    <div className="grid w-full max-w-md grid-cols-2 gap-2 sm:gap-3">
      {summary.map(({ label, amount }) => (
        <AdminCard key={label} padding="none" bodyClassName="flex items-start gap-2 p-3 sm:items-center sm:gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-blue-50 text-blue-700" aria-hidden="true">
            <Wallet size={15} />
          </span>
          <dl className="min-w-0">
            <dt className="text-xs font-medium text-slate-600">{label}</dt>
            <dd className="mt-0.5 break-words text-lg font-semibold leading-tight text-slate-900 tabular-nums">{money(amount)}</dd>
          </dl>
        </AdminCard>
      ))}
    </div>
    <AdminRecordTabs label="Partner finance sections" tabs={[{ id: 'payouts', label: 'Payments' }, { id: 'invoices', label: 'Invoices' }]}>
      <AdminRecordPanel id="payouts">
        <div className="grid gap-4">
        <AdminCard title="Outstanding by booking" subtitle="Owner balances for completed rentals and cancellation settlements"
          icon={<Wallet size={16} />} padding="none">
          <AdminDataTable rows={outstanding} rowKey={(row) => row.id} columns={pendingColumns} ariaLabel="Outstanding payouts"
            emptyState={{ title: 'No outstanding owner payouts' }}
            mobileRender={(row) => <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-slate-900">{row.vehicle}</strong>
                <StatusBadge status={row.payout_status} />
              </div>
              <p className="text-xs text-slate-600">{row.reference} · {formatShortDate(row.end)}</p>
              <p className="text-sm text-slate-900">{row.remaining === null ? 'Amount under review'
                : `${money(row.remaining)} outstanding · ${money(row.paid_out)} paid`}</p>
            </div>} />
        </AdminCard>
        {cancelled.length > 0 && <AdminCard title="Cancelled bookings" icon={<Wallet size={16} />} padding="none">
          <ul className="divide-y divide-slate-200">
            {cancelled.map((row) => (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-slate-900">{row.vehicle}</p>
                  <p className="mt-1 text-xs text-slate-600">{row.reference}
                    {row.cancellation?.date && ' · ' + formatShortDate(row.cancellation.date)}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Paid {money(row.paid_out)} · Outstanding {row.remaining === null ? 'under review' : money(row.remaining)}
                  </p>
                </div>
                <StatusBadge status="cancelled" label={cancellationLabel(row.cancellation?.by)} />
              </li>
            ))}
          </ul>
        </AdminCard>}
        <AdminCard title="Payment history" icon={<Wallet size={16} />} padding="none">
          <AdminDataTable rows={dashboard.payments} rowKey={(row) => row.id} columns={paymentColumns} ariaLabel="Payment history"
            emptyState={{ title: 'No owner payments recorded yet' }}
            mobileRender={(row) => <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-slate-900">{paymentKind(row.kind)} · {money(row.amount)}</strong>
                <StatusBadge status={row.status} />
              </div>
              <p className="text-xs text-slate-600">{row.vehicle} · {row.booking_reference}</p>
              <p className="text-xs text-slate-600">{row.reference} · {formatShortDate(row.date)}</p>
            </div>} />
        </AdminCard>
        </div>
      </AdminRecordPanel>
      <AdminRecordPanel id="invoices">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <AdminButton icon={<FilePlus2 size={16} />} variant="primary" disabled={!eligible.length || showForm}
              onClick={() => { setShowForm(true); setSaved(false); setError(''); setDate(dashboard.today); }}>Submit invoice</AdminButton>
            {!eligible.length && <p className="text-sm text-slate-600">Invoices can be submitted for completed bookings that still need one.</p>}
            {saved && <p role="status" className="text-sm font-medium text-emerald-700">Invoice submitted for review.</p>}
          </div>
          {showForm && <AdminCard title="Submit a booking invoice">
            <form onSubmit={submit} className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-medium">Completed booking
                  <select name="booking" required autoFocus className={ADMIN_INPUT_CLASS} defaultValue="">
                    <option value="" disabled>Select a booking</option>
                    {eligible.map((booking) => <option key={booking.id} value={booking.id}>{booking.reference} · {booking.vehicle}</option>)}
                  </select>
                </label>
                <label className="grid gap-1.5 text-xs font-medium">Invoice number
                  <input name="number" required maxLength={60} className={ADMIN_INPUT_CLASS} />
                </label>
                <div className="grid gap-1.5 text-xs font-medium">
                  <label htmlFor="partner-invoice-date">Invoice date</label>
                  <AdminDatePicker id="partner-invoice-date" ariaLabel="Invoice date" value={date} allowClear={false}
                    todayDate={dashboard.today} onChange={setDate} />
                </div>
                <label className="grid gap-1.5 text-xs font-medium">Invoice amount (₹)
                  <input name="amount" required type="text" inputMode="decimal" pattern="[0-9]{1,9}(\.[0-9]{1,2})?"
                    className={ADMIN_INPUT_CLASS} />
                </label>
              </div>
              <label className="grid gap-1.5 text-xs font-medium">Invoice PDF (up to 5 MB)
                <input name="pdf" type="file" accept="application/pdf,.pdf" required
                  className="w-full rounded-lg border border-slate-200 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:font-medium file:text-blue-700" />
              </label>
              {error && <PartnerError message={error} />}
              <div className="flex flex-wrap gap-2">
                <AdminButton type="submit" variant="primary" loading={busy}>Send for review</AdminButton>
                <AdminButton disabled={busy} onClick={() => setShowForm(false)}>Cancel</AdminButton>
              </div>
            </form>
          </AdminCard>}
          <PartnerInvoiceList invoices={dashboard.invoices} fileUrl={(id) => '/api/partner/invoices/' + id + '/file'} />
        </div>
      </AdminRecordPanel>
    </AdminRecordTabs>
  </>;
}
