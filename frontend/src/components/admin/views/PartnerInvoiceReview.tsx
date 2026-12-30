import { useEffect, useRef, useState, type FormEvent } from 'react';
import { admin } from '../../../services/admin';
import type { PartnerInvoice } from '../../../services/partner';
import { PartnerError } from '../../partner/PartnerControls';
import { PartnerInvoiceList } from '../../partner/PartnerInvoiceList';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import { ADMIN_TEXTAREA_CLASS } from '../ui/tokens';

export function PartnerInvoiceReview({ ownerId }: { ownerId: string }) {
  const [invoices, setInvoices] = useState<PartnerInvoice[]>();
  const [selected, setSelected] = useState<PartnerInvoice>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let live = true;
    admin<PartnerInvoice[]>('partner-invoices/owner/' + ownerId)
      .then((rows) => { if (live) setInvoices(rows); })
      .catch((failure: Error) => { if (live) setError(failure.message); });
    return () => { live = false; };
  }, [ownerId, revision]);

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || lock.current) return;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    if (!(button instanceof HTMLButtonElement)) return;
    const status = button.value;
    const note = String(new FormData(event.currentTarget).get('note') ?? '').trim();
    if (status === 'rejected' && !note) { setError('Enter the reason the owner needs to update the invoice.'); return; }
    setError('');
    setBusy(true);
    lock.current = true;
    try {
      await admin('partner-invoices/review/' + selected.id, { status, note });
      setSelected(undefined);
      setRevision((seq) => seq + 1);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <div className="grid gap-4">
    {error && <PartnerError message={error} onRetry={!selected ? () => { setError(''); setRevision((seq) => seq + 1); } : undefined} />}
    {invoices ? <PartnerInvoiceList invoices={invoices} fileUrl={(id) => '/api/admin/partner-invoices/file/' + id}
      rowAction={(invoice) => invoice.status === 'submitted'
        ? <AdminButton size="sm" variant="outline" disabled={busy} onClick={() => { setError(''); setSelected(invoice); }}>Review</AdminButton>
        : undefined} /> : !error && <p role="status" className="text-sm text-slate-600">Loading invoices…</p>}
    {selected && <AdminCard title={'Review invoice ' + selected.number}>
      <form onSubmit={review} className="grid gap-3">
        <label className="grid gap-1.5 text-xs font-medium">
          Review note (required when returning an invoice)
          <textarea key={selected.id} name="note" maxLength={500} rows={3} autoFocus className={ADMIN_TEXTAREA_CLASS} />
        </label>
        <div className="flex flex-wrap gap-2">
          <AdminButton type="submit" value="approved" variant="primary" disabled={busy}>Approve invoice</AdminButton>
          <AdminButton type="submit" value="rejected" variant="danger" disabled={busy}>Return invoice</AdminButton>
          <AdminButton disabled={busy} onClick={() => { setSelected(undefined); setError(''); }}>Cancel</AdminButton>
        </div>
      </form>
    </AdminCard>}
  </div>;
}
