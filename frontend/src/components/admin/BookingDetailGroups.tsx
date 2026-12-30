import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createCommandKeys } from '../../services/admin';
import { cancellationLabel } from '../../services/bookingCancellation';
import { show, type Item } from '../../services/operations';
import { EMPTY_FACT } from './adminFacts';
import { formatShortDate, formatStatusLabel } from './adminUi';
import { AdminDatePicker } from './AdminDatePicker';
import { AdminButton } from './ui/AdminButton';
import type { DetailField } from './ui/AdminDetailGrid';
import { AdminFactList } from './ui/AdminFactList';
import { InlineFactCard } from './ui/InlineFactCard';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS } from './ui/tokens';

type EditGroup = 'schedule' | 'terms' | 'payment';

export function BookingFactGrid({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 items-start gap-4 px-4 pb-4 sm:px-5 lg:grid-cols-2">{children}</div>;
}

export function BookingFactGroup({ title, fields }: { title: string; fields: DetailField[] }) {
  return <InlineFactCard title={title} isEditing={false} inset>
    <AdminFactList fields={fields} columns />
  </InlineFactCard>;
}

export function BookingDetailGroups({ row, canEdit, canFinance, canEditPayments, onSave }: {
  row: Item;
  canEdit: boolean;
  canFinance: boolean;
  canEditPayments: boolean;
  onSave: (command: Record<string, unknown>) => Promise<void>;
}) {
  const [editor, setEditor] = useState<{ group: EditGroup; height?: number }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const [commandKey] = useState(createCommandKeys);
  const active = row.status === 'active';
  const editable = canEdit && ['pending', 'draft', 'awaiting_confirmation', 'confirmed', 'active'].includes(String(row.status));

  function close() {
    if (lock.current) return;
    setEditor(undefined);
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>, group: EditGroup) {
    event.preventDefault();
    if (lock.current) return;
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      action: 'edit', id: row.id, revision: row.revision, start: row.start, end: row.end,
      reason: String(form.get('reason') ?? '').trim(),
    };
    if (!body.reason) {
      setError('Add a reason for this change.');
      return;
    }
    if (group === 'schedule') {
      if (!active) body.start = form.get('start');
      body.end = form.get('end');
      if (!body.start || !body.end || String(body.start) > String(body.end)) {
        setError('Choose a valid start and end date.');
        return;
      }
      if (['confirmed', 'active'].includes(String(row.status))
        && (String(body.end) > String(row.end) || String(body.start) < String(row.start))) {
        setError('Use Extend rental to add days at the end of this booking.');
        return;
      }
    } else if (group === 'terms') {
      body.terms = String(form.get('terms') ?? '');
    } else {
      const advance = String(form.get('advance') ?? '').trim();
      if (advance !== '') body.advance = advance;
      const dueDate = form.get('dueDate');
      if (dueDate) body.dueDate = dueDate;
    }
    if (form.get('confirm')) body.confirm = true;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await onSave({ ...body, key: commandKey('bookings', body) });
      setEditor(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to save the booking.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const fact = (label: string, value: unknown, key = ''): DetailField => ({
    label, value: value == null || value === '' ? EMPTY_FACT : show(key, value),
  });
  const dateFact = (label: string, value: unknown) => fact(label, value ? formatShortDate(value) : null);
  function activityFacts(label: string, value: unknown): DetailField[] {
    if (!value || typeof value !== 'object') return [];
    const { notes, time } = value as { notes?: string; time?: string };
    return [fact(label + ' time', time), fact(label + ' notes', notes)];
  }

  function editCard(group: EditGroup, title: string, fields: DetailField[], allowed = editable) {
    const isEditing = editor?.group === group;
    return <InlineFactCard title={title} inset isEditing={isEditing} lockedHeight={isEditing ? editor.height : undefined}
      canEdit={allowed} disabled={busy}
      onEdit={(height) => { setEditor({ group, height }); setError(''); }} onCancel={close}
      editor={isEditing && (
        <form className="grid gap-3" onSubmit={(event) => void submit(event, group)}>
          <fieldset disabled={busy} className="grid min-w-0 gap-3">
            {group === 'schedule' && <>
              <label className={ADMIN_LABEL_CLASS}>Start date
                <AdminDatePicker name="start" ariaLabel="Start date" defaultValue={String(row.start ?? '')} allowClear={false} disabled={active || busy} />
              </label>
              <label className={ADMIN_LABEL_CLASS}>End date
                <AdminDatePicker name="end" ariaLabel="End date" defaultValue={String(row.end ?? '')} allowClear={false} disabled={busy} />
              </label>
            </>}
            {group === 'terms' && <label className={ADMIN_LABEL_CLASS}>Rental terms
              <textarea name="terms" rows={3} maxLength={3000} className={ADMIN_INPUT_CLASS} defaultValue={String(row.terms ?? '')} />
            </label>}
            {group === 'payment' && <>
              <label className={ADMIN_LABEL_CLASS}>Agreed advance (₹)
                <input name="advance" type="number" min="0" step="0.01" className={ADMIN_INPUT_CLASS}
                  defaultValue={typeof row.advance === 'number' && row.advanceAgreed !== false ? row.advance / 100 : ''} />
              </label>
              <label className={ADMIN_LABEL_CLASS}>Payment due date
                <AdminDatePicker name="dueDate" ariaLabel="Payment due date" defaultValue={String(row.dueDate ?? '')} allowClear={false} disabled={busy} />
              </label>
            </>}
            <label className={ADMIN_LABEL_CLASS}>Reason for change
              <textarea name="reason" required rows={2} maxLength={3000} className={ADMIN_INPUT_CLASS} />
            </label>
            {canEditPayments && row.max != null && (
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input name="confirm" type="checkbox" className="mt-0.5 rounded border-slate-300" />
                Approve exceeding the maximum rental duration
              </label>
            )}
          </fieldset>
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <AdminButton type="submit" size="sm" variant="primary" loading={busy}>Save</AdminButton>
            <AdminButton size="sm" disabled={busy} onClick={close}>Cancel</AdminButton>
          </div>
        </form>
      )}>
      <AdminFactList columns fields={fields} />
    </InlineFactCard>;
  }

  return <BookingFactGrid>
    <BookingFactGroup title="Vehicle and location" fields={[
      fact('Vehicle', row.listing_title || row.title), fact('Category', row.category ? formatStatusLabel(row.category) : null), fact('City', row.city),
    ]} />
    <BookingFactGroup title="Customer and owner" fields={[
      fact('Customer', row.customer || row.name), fact('Phone', row.phone), fact('Owner', row.owner_name),
    ]} />
    {editCard('schedule', 'Rental schedule', [
      dateFact('Start date', row.start), dateFact('End date', row.end),
      fact('Rental type', row.period ? formatStatusLabel(row.period) : null), fact('Rental days', row.days),
      ...(row.min != null ? [fact('Minimum rental days', row.min)] : []),
      ...(row.max != null ? [fact('Maximum rental days', row.max)] : []),
    ])}
    {editCard('terms', 'Rental terms', [
      fact('Agreement status', row.agreement ? formatStatusLabel(row.agreement) : null),
      ...(canFinance ? [fact('Rental terms', row.terms)] : []),
    ], editable && canFinance)}
    {canFinance && editCard('payment', 'Payment terms', [
      fact('Customer rent', row.rent, 'rent'),
      fact('Agreed advance', row.advance, 'advance'), dateFact('Payment due date', row.dueDate),
      fact('Tax', row.tax, 'tax'), fact('Owner amount', row.owner, 'owner'),
      fact('Commission rule', row.rule),
    ], editable && canEditPayments)}
    {row.status === 'cancelled' && <BookingFactGroup title="Cancellation" fields={[
      fact('Status', cancellationLabel(row.cancelledBy)), dateFact('Cancelled on', row.cancelled),
      fact('Cancellation details', row.cancellation),
    ]} />}
    {Boolean(row.handover || row.return || row.completed || row.dispute || row.condition) &&
      <BookingFactGroup title="Rental activity" fields={[
        ...activityFacts('Handover', row.handover),
        ...activityFacts('Return', row.return),
        ...(row.completed ? [dateFact('Completed on', row.completed)] : []),
        ...(row.dispute ? [fact('Dispute details', row.dispute)] : []),
        ...(row.condition ? [fact('Condition notes', row.condition)] : []),
      ]} />}
  </BookingFactGrid>;
}
