import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CircleCheck, X } from 'lucide-react';
import { today } from '../../../../../shared/enquiries';
import { admin, createCommandKeys, money } from '../../../services/admin';
import type { Item } from '../../../services/operations';
import { AdminButton } from '../ui/AdminButton';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS } from '../ui/tokens';

type QueuedPayout = { id: string; revision: number; method: string; transaction: string };

export function OwnerPayoutDialog({ row, onClose, onRecorded }: {
  row: Item;
  onClose: () => void;
  onRecorded: (reference?: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [commandKey] = useState(createCommandKeys);
  const existing = row.payout_entry as QueuedPayout | null;
  const payout = Number(row.payable_now);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const fields = new FormData(event.currentTarget);
    const date = String(fields.get('date'));
    const reason = String(fields.get('reason')).trim() || 'Owner transfer confirmed by Moveon';
    const transaction = String(fields.get('transaction') ?? '').trim();
    if (!existing && !transaction) {
      setError('Enter the transfer reference.');
      return;
    }
    const common = { id: row.id, revision: row.revision, date, reason, status: 'paid' };
    const body = existing
      ? { ...common, action: 'settle', entry: existing.id, entryRevision: existing.revision }
      : { ...common, action: 'finance', kind: row.payout_kind, amount: (payout / 100).toFixed(2),
        method: String(fields.get('method')), transaction, payer: 'Moveon', recipient: row.owner_name };
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await admin<{ reference?: string }>('ops/finance', { ...body, key: commandKey('finance', body) });
      onRecorded(result.reference);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to record the payout.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="owner-payout-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    className="mvm-admin-clean w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/45">
    <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5">
      <div>
        <h2 id="owner-payout-title" className="text-lg font-semibold">Mark payout completed</h2>
        <p className="mt-1 text-sm text-slate-600">Record the transfer after paying the owner.</p>
      </div>
      <AdminButton icon={<X size={16} />} size="sm" variant="ghost" aria-label="Close" disabled={busy} onClick={onClose} />
    </div>
    <form onSubmit={(event) => void submit(event)} className="grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 p-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold">{String(row.owner_name ?? 'Owner')}</p>
          <p className="text-xs text-slate-600">{String(row.booking_reference)}</p>
        </div>
        <strong className="text-xl tabular-nums text-blue-900">{money(payout)}</strong>
      </div>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        {existing ? <p className="break-all text-sm text-slate-600 sm:col-span-2">{existing.method} {'\u00b7'} {existing.transaction}</p> :
          <label className={ADMIN_LABEL_CLASS}>Transfer method
            <select name="method" className={ADMIN_INPUT_CLASS}><option>Bank transfer</option><option>UPI</option><option>Cash</option><option>Cheque</option></select>
          </label>}
        <label className={ADMIN_LABEL_CLASS}>Date paid
          <input name="date" type="date" required defaultValue={today()} max={today()} className={ADMIN_INPUT_CLASS} />
        </label>
        {!existing && <label className={ADMIN_LABEL_CLASS + ' sm:col-span-2'}>Transfer reference
          <input name="transaction" required maxLength={120} className={ADMIN_INPUT_CLASS} />
        </label>}
        <label className={ADMIN_LABEL_CLASS + ' sm:col-span-2'}>Note (optional)
          <input name="reason" maxLength={240} className={ADMIN_INPUT_CLASS} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
        <AdminButton disabled={busy} onClick={onClose}>Cancel</AdminButton>
        <AdminButton variant="primary" type="submit" loading={busy} icon={<CircleCheck size={16} />}>Mark completed</AdminButton>
      </div>
    </form>
  </dialog>;
}
