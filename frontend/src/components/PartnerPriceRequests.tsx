import { useEffect, useState, type FormEvent } from 'react';
import { admin, money } from '../services/admin';
import { partnerRequest } from '../services/partner';
import { AdminButton } from './admin/ui/AdminButton';
import { ADMIN_INPUT_CLASS } from './admin/ui/tokens';
import { calculatePrice } from '../../../shared/pricing';

type PriceRequest = { id: string; period: string; amount_paise: number; previous_paise: number; status: string; reason: string | null };
export function PartnerPriceRequests({ id, rates, requests, review = false, onChanged }: {
  id: string; rates?: { period: string; amount_paise: number | null }[]; requests?: PriceRequest[];
  review?: boolean; onChanged?: () => void | Promise<void>;
}) {
  const [rows, setRows] = useState(requests ?? []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [commission, setCommission] = useState('10');
  useEffect(() => {
    if (!review) return;
    let alive = true;
    admin<PriceRequest[]>('price-requests/' + id).then((items) => { if (alive) setRows(items); })
      .catch((failure: Error) => { if (alive) setError(failure.message); });
    return () => { alive = false; };
  }, [id, review]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setError(''); setNotice('');
    try {
      if (review) {
        await admin('price-requests/' + id, { ...fields, status: fields.decision, type: 'percent', commission });
        setRows(await admin<PriceRequest[]>('price-requests/' + id));
        await onChanged?.();
      } else {
        await partnerRequest('listings/' + id, { body: fields });
        setNotice('Price change sent to Moveon for review. Your published price stays in place until approved.');
        await onChanged?.();
      }
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save price request.'); }
    finally { setBusy(false); }
  }
  return <section className="mt-4 space-y-3 border-t border-slate-200 pt-4" aria-label="Owner price requests">
    <h3 className="text-sm font-semibold text-slate-900">{review ? 'Owner price change requests' : 'Request a price change'}</h3>
    {!review && <form onSubmit={(event) => void submit(event)} className="grid gap-2 sm:grid-cols-3">
      <label className="text-xs text-slate-600">Rental type<select name="period" required className={ADMIN_INPUT_CLASS}>
        {rates?.map((rate) => <option key={rate.period} value={rate.period}>{rate.period} ({money(rate.amount_paise)})</option>)}
      </select></label>
      <label className="text-xs text-slate-600">New owner rate (INR)<input name="amount" type="number" min="0.01" step="0.01" required className={ADMIN_INPUT_CLASS} /></label>
      <div className="self-end"><AdminButton type="submit" disabled={busy} size="sm">Send for approval</AdminButton></div>
    </form>}
    {review && !rows.length && <p className="text-sm text-slate-500">No price change requests.</p>}
    {(review ? rows : requests ?? rows).map((row) => <div key={row.id} className="rounded-lg border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><strong className="capitalize">{row.period}: {money(row.previous_paise)} ? {money(row.amount_paise)}</strong><span className="capitalize">{row.status}</span></div>
      {row.reason && <p className="mt-1 text-slate-600">{row.reason}</p>}
      {review && row.status === 'pending' && <form onSubmit={(event) => void submit(event)} className="mt-3 grid gap-2">
        <input type="hidden" name="id" value={row.id} />
        <label className="text-xs">Moveon commission (%)<input value={commission} onChange={(event) => setCommission(event.target.value)} className={ADMIN_INPUT_CLASS} type="number" min="0" step="0.01" required /></label>
        <p className="text-xs">Customer price after approval: {money(calculatePrice(Number(row.amount_paise), 'percent', commission)?.final ?? null)}</p>
        <input name="reason" aria-label="Review reason" placeholder="Reason (required when rejecting)" maxLength={500} className={ADMIN_INPUT_CLASS} />
        <div className="flex gap-2"><AdminButton name="status" value="approved" type="submit" disabled={busy} onClick={(event) => {
          const input = event.currentTarget.form?.querySelector<HTMLInputElement>('[name=decision]'); if (input) input.value = 'approved';
        }}>Accept price</AdminButton><AdminButton type="submit" disabled={busy} onClick={(event) => {
          const input = event.currentTarget.form?.querySelector<HTMLInputElement>('[name=decision]'); if (input) input.value = 'rejected';
        }}>Reject</AdminButton></div><input type="hidden" name="decision" defaultValue="approved" />
      </form>}
    </div>)}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
  </section>;
}
