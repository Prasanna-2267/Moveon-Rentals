import { useRef, useState } from 'react';
import { AlertCircle, ChevronDown, Info } from 'lucide-react';
import {
  NOTIFICATION_TYPES,
  choices,
  fieldLabel,
  forms,
  permissions,
  type Item,
  type ResponseData,
} from '../services/operations';
import { createCommandKeys, human, money } from '../services/admin';
import { today } from '../../../shared/enquiries';
import { AdminDatePicker } from './admin/AdminDatePicker';
import { AdminSelect } from './admin/AdminSelect';
import { LocationFields } from './admin/LocationFields';
import { AdminButton } from './admin/ui/AdminButton';
import { AdminCard } from './admin/ui/AdminCard';
import {
  ADMIN_INPUT_CLASS,
  ADMIN_LABEL_CLASS,
  ADMIN_TEXTAREA_CLASS,
} from './admin/ui/tokens';

const dates = [
  'start',
  'end',
  'date',
  'follow_up',
  'dueDate',
  'refundDue',
  'effective',
  'from',
  'to',
  'requestedFrom',
  'requestedTo',
  'window',
];

function encode(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(Error('Unable to read file.'));
    reader.readAsDataURL(file);
  });
}

type Props = {
  section: string;
  action: string;
  row?: Partial<Item>;
  options: ResponseData['choices'];
  canFinance?: boolean;
  fileMB?: number;
  save: (b: Record<string, unknown>) => Promise<void>;
  cancel: () => void;
};

const defaultStaffRights = [
  'vehicles',
  'enquiries',
  'owners',
  'customers',
  'bookings',
  'calendar',
  'approve',
  'active',
];
const financeOnlyBookingFields = [
  'quotedOwner',
  'quotedPrice',
  'advance',
  'dueDate',
  'tax',
  'fee',
  'ownerFee',
  'refundDue',
];

export function OperationForm({
  section,
  action,
  row,
  options,
  canFinance = true,
  fileMB = 10,
  save,
  cancel,
}: Props) {
  const maxFileMB = Math.min(10, Math.max(1, Number(fileMB || 10)));
  const maxFileBytes = maxFileMB * 1048576;
  const [kind, setKind] = useState(action === 'settle' ? String(row?.kind) : section === 'finance' ? 'refund' : 'advance');
  const [error, setError] = useState('');
  const [invalidDraftName, setInvalidDraftName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState<Record<string, { recipients?: string; template?: string }>>(() => {
    const raw = row?.notificationRules;
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, { recipients?: string; template?: string }>)
      : {};
  });
  const lock = useRef(false);
  const [commandKey] = useState(createCommandKeys);
  const fields = forms[action] || forms[section];
  const vehicleEnquiry = action === 'convert' && row?.source === 'vehicle';
  const reviewingRate = section === 'bookings' && action === 'confirm' && row?.confirmation_rate !== undefined;
  const confirming = section === 'bookings' && action === 'confirm';
  const canIssuePaymentLink = confirming && canFinance && row?.razorpayAvailable === true;
  const canConfirm = !confirming || (
    ['pending', 'draft', 'awaiting_confirmation'].includes(String(row?.status)) && row?.confirmation_rate !== null
  );
  const finance = section === 'finance';
  const payment = [
    'advance',
    'balance',
    'additional',
    'deposit',
    'payout',
    'owner_remittance',
    'cancellation_settlement',
    'refund',
    'deposit_refund',
  ].includes(kind);

  const hidden: Record<string, boolean> = finance
    ? {
        holder: kind !== 'deposit',
        status:
          !payment ||
          kind.includes('refund') ||
          ['owner_remittance', 'cancellation_settlement'].includes(kind),
        collector: !['advance', 'balance', 'additional', 'refund'].includes(kind),
        original: !kind.includes('refund') && kind !== 'reversal',
        ownerShare: kind !== 'discount',
        beneficiary: !['charge', 'deduction'].includes(kind),
        type: !['charge', 'deduction'].includes(kind),
        payer: !payment && !['charge', 'deduction'].includes(kind),
        recipient: !payment,
        method: !payment,
        transaction: !payment,
        amount: kind === 'reversal',
      }
    : section === 'bookings' && !canFinance
      ? {
          ...Object.fromEntries(financeOnlyBookingFields.map((k) => [k, true])),
          ...(action === 'confirm' || action === 'edit' ? { confirm: true } : {}),
        }
      : { name: section === 'staff' && !!row };

  const helperBanner =
    action === 'extend'
      ? 'Keep the same vehicle and booking. Moveon checks the new end date and drop-off buffer. If extra rent is due, share the Razorpay link to confirm the extension.'
      : section === 'settings'
      ? 'Enter commission as a percentage of owner rate or a fixed amount in INR. Local email is logged only. Separate recipients with commas. Template fields are {reference}, {section}, {status}.'
      : section === 'content'
        ? 'Use plain text. Enter FAQ items on separate lines as question | answer. For the homepage image, enter an existing path under /images/.'
        : finance
          ? 'Record refunds, owner settlements and adjustments in INR. Razorpay records verified customer payments automatically. Ledger entries do not transfer money.'
          : vehicleEnquiry
            ? `${String(row?.name || '')} · ${String(row?.phone || '')}. Saving shows a pending booking on the calendar. Confirmation reserves the dates.`
          : reviewingRate
            ? row?.confirmation_rate === null
              ? 'The truck or rental rate is unavailable. Check the listing before confirming.'
              : row?.confirmation_rate === 'quote'
                ? 'This rental requires an agreed quote. Enter the owner and customer prices before confirming.'
                : `Current customer rate is ${money(Number(row?.confirmation_rate))} (${String(row?.period)} rental). Check this rate with the customer before confirming.`
          : action === 'create'
            ? 'Select a customer or enter a new name and phone. Saving creates a draft booking.'
            : action === 'cancel'
              ? 'Cancellation releases the rental dates and delivery buffers. The details you enter are visible to the customer and owner. Any refunds are tracked in finance.'
            : action === 'confirm'
              ? 'Uses the current verified rate. Partial weeks and months round up. Monthly units use the configured number of days. Enter quote fields only for custom quotes.'
              : action === 'dispute'
                ? row?.dispute
                  ? 'Resolve the dispute'
                  : 'Flag this booking as disputed'
                : '';

  return (
    <AdminCard title={action === 'extend' ? 'Extend rental' : action === 'agreement' ? 'Upload rental agreement'
      : section === 'locations' ? (row ? 'Edit location' : 'Add location') : `${human(action)} · ${human(section)}`}
      padding={section === 'locations' ? 'sm' : 'md'} className={section === 'locations' ? 'w-full max-w-xl' : undefined}>
      <form
        className={`mvm-admin-clean flex flex-col ${section === 'locations' ? 'gap-3' : 'gap-5'}`}
        onSubmit={async (e) => {
          e.preventDefault();
          if (lock.current || !canConfirm) return;
          const form = new FormData(e.currentTarget);
          if (section === 'drafts' && !String(form.get('name') ?? '').trim()) {
            setError('');
            setInvalidDraftName(true);
            e.currentTarget.querySelector<HTMLInputElement>('[name="name"]')?.focus();
            return;
          }
          lock.current = true;
          setInvalidDraftName(false);
          setBusy(true);
          setError('');
          try {
            const submitter = (e.nativeEvent as SubmitEvent).submitter;
            const values: Record<string, unknown> = {
              action: canIssuePaymentLink && submitter?.getAttribute('value') === 'razorpay' ? 'razorpay_checkout' : action,
            };
            if (section === 'settings') values.status = 'active';
            if (row) {
              values.revision = row.revision;
              if (action === 'convert') {
                values.enquiry_id = row.id;
                values.action = 'create';
              } else values.id = row.id;
            }
            if (action === 'settle' && row) {
              values.entry = row.id;
              values.entryRevision = row.revision;
              values.id = row.booking_id;
              values.revision = row.bookingRevision;
            }
            for (const [k, v] of form) {
              if (typeof v === 'string')
                values[k] =
                  v === '__checked__' && (section === 'staff' || k === 'confirm')
                    ? true
                    : v;
              else if (v.size) {
                if (v.size > maxFileBytes) throw Error('Maximum file size is ' + maxFileMB + ' MB.');
                values.file = await encode(v);
                values.mime = v.type;
              }
            }
            if (section === 'settings') values.notificationRules = JSON.stringify(rules);
            if (reviewingRate) values.reviewedRate = row?.confirmation_rate;
            if (action === 'extend' && (!values.end || String(values.end) <= String(row?.end))) {
              throw new Error('Choose an end date after the current booking ends.');
            }
            await save({ ...values, key: commandKey(section, values) });
          } catch (err) {
            setError((err as Error).message);
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        {helperBanner && (
          <div className="rounded-[8px] bg-[#EFF6FF] border border-[#BFDBFE] px-3.5 py-2.5 text-[12.5px] text-[#1E40AF] flex items-start gap-2 leading-relaxed">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#1D4ED8]" aria-hidden="true" />
            <span>{helperBanner}</span>
          </div>
        )}
        {confirming && Boolean(row?.start && row?.end) && (
          <p className="text-[13px] text-[#334155]">
            Rental dates {String(row?.start)} to {String(row?.end)}
          </p>
        )}

        <fieldset disabled={busy} className={`grid sm:grid-cols-2 min-w-0 ${section === 'locations' ? 'gap-2.5' : 'gap-4'}`}>
          {section === 'locations' && <LocationFields row={row} />}
          {fields
            .split(' ')
            .filter((k) => k && !hidden[k])
            .map((k) => {
              const checkbox =
                (section === 'staff' && [...permissions, 'active', 'super'].includes(k)) ||
                k === 'confirm';
              const val = row?.[k];
              const initial = String(
                k === 'date'
                  ? today()
                  : finance
                    ? k === 'kind'
                      ? kind
                      : k === 'status' && kind === 'payout'
                      ? 'pending'
                      : ''
                    : k === 'advance'
                      ? val
                        ? Number(val) / 100
                        : ''
                      : (val ?? ''),
              );
              const list =
                k === 'status' && action === 'settle'
                  ? kind === 'payout'
                    ? 'paid|processing|failed|on_hold'
                    : 'received|failed'
                  : k === 'status' && finance
                    ? kind === 'payout'
                      ? 'pending|processing|paid|failed|on_hold'
                      : 'received|pending|failed'
                    : choices(section, k);
              const originals =
                k === 'original' && Array.isArray(row?.entries)
                  ? row.entries
                      .filter((e: Item) => String(e.status) === 'received')
                      .map((e: Item) => ({
                        id: e.id,
                        label: String(e.reference) + ' · ' + String(e.kind) + ' · ₹' + Number(e.amount) / 100,
                      }))
                  : null;
              const availableOptions =
                originals ||
                options[k] ||
                list
                  ?.split('|')
                  .filter((v) => v !== 'converted')
                  .map((id) => ({ id, label: k === 'state' ? id : human(id) }));
              const rawOpts = finance && k === 'kind' && action !== 'settle'
                ? availableOptions?.filter(({ id }) => !['advance', 'balance', 'additional', 'deposit'].includes(String(id)))
                : availableOptions;
              const opts =
                rawOpts && val && !rawOpts.some((o) => String(o.id) === String(val))
                  ? [...rawOpts, { id: String(val), label: String(val) }]
                  : rawOpts;

              if (checkbox) {
                return (
                  <label
                    key={k}
                    className="min-w-0 flex items-center gap-2.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-[13px] font-medium text-[#0F172A] cursor-pointer hover:border-[#CBD5E1] transition-colors"
                  >
                    <input
                      type="checkbox"
                      data-clean=""
                      name={k}
                      value="__checked__"
                      defaultChecked={
                        !!val ||
                        row?.permissions?.includes(k) ||
                        (!row && section === 'staff' && defaultStaffRights.includes(k))
                      }
                      className="h-4 w-4 rounded-[4px] border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#3B82F6]/25"
                    />
                    <span>{fieldLabel(k)}</span>
                  </label>
                );
              }

              const isTextarea = ['text', 'description', 'notes', 'note', 'terms', 'reason', 'template', 'cancellation'].includes(k);

              return (
                <label
                  key={k}
                  className={`min-w-0 flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS} ${
                    isTextarea ? 'sm:col-span-2' : ''
                  }`}
                >
                  <span>
                    {action === 'extend' && k === 'end' ? 'New end date' : k === 'file' ? fieldLabel(k) + ' (' + maxFileMB + ' MB max)'
                      : action === 'cancel' && k === 'cancellation' ? 'Cancellation details for customer and owner' : fieldLabel(k)}
                  </span>
                  {opts ? (
                    <AdminSelect
                      key={k === 'status' ? kind : k}
                      name={k}
                      defaultValue={initial}
                      disabled={vehicleEnquiry && k === 'listing_id'}
                      placeholder={
                        options[k] || section === 'settings' || k === 'collector'
                          ? 'Select…'
                          : opts[0]?.label || 'Select…'
                      }
                      options={[
                        ...(options[k] || section === 'settings' || k === 'collector'
                          ? [{ id: '', label: 'Select…' }]
                          : []),
                        ...opts.map((o) => ({ id: String(o.id), label: o.label })),
                      ]}
                      onChange={(nextVal) => {
                        if (k === 'kind') setKind(nextVal);
                      }}
                    />
                  ) : k === 'file' ? (
                    <input
                      type="file"
                      data-clean=""
                      name={k}
                      required={action === 'agreement'}
                      accept="image/jpeg,image/png,application/pdf"
                      className="block w-full rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#334155] file:mr-3 file:rounded-[6px] file:border file:border-[#E2E8F0] file:bg-white file:px-2.5 file:py-1 file:text-[12px] file:font-medium file:text-[#0F172A] hover:file:bg-[#EFF6FF]"
                    />
                  ) : isTextarea ? (
                    <textarea
                      rows={section === 'locations' ? 2 : 3}
                      data-clean=""
                      name={k}
                      defaultValue={initial}
                      className={ADMIN_TEXTAREA_CLASS}
                    />
                  ) : dates.includes(k) ? (
                    <AdminDatePicker name={k} defaultValue={action === 'extend' ? '' : initial}
                      minDate={action === 'extend' && row?.end ? String(row.end) : undefined}
                      ariaLabel={action === 'extend' ? 'New end date' : undefined} />
                  ) : (
                    <input
                      data-clean=""
                      name={k}
                      defaultValue={initial}
                      aria-invalid={k === 'name' && invalidDraftName ? true : undefined}
                      aria-describedby={k === 'name' && invalidDraftName ? 'draft-name-error' : undefined}
                      onChange={k === 'name' && invalidDraftName ? (e) => {
                        if (e.target.value.trim()) setInvalidDraftName(false);
                      } : undefined}
                      type={
                        ['time', 'expires'].includes(k)
                          ? 'datetime-local'
                          : k === 'email'
                            ? 'email'
                            : 'text'
                      }
                      className={ADMIN_INPUT_CLASS}
                    />
                  )}
                  {k === 'name' && invalidDraftName && (
                    <span id="draft-name-error" role="alert" className="text-[#BE123C]">Enter a draft name.</span>
                  )}
                </label>
              );
            })}
        </fieldset>

        {section === 'settings' && (
          <details className="group border border-[#E2E8F0] rounded-[12px] p-4 bg-[#F8FAFC]">
            <summary className="text-[13.5px] font-semibold text-[#0F172A] cursor-pointer flex items-center justify-between gap-2 list-none">
              <span>Per-notification type templates and recipients (optional overrides)</span>
              <ChevronDown
                className="w-4 h-4 text-[#64748B] transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="text-[12.5px] text-[#64748B] mt-1.5 mb-3.5">
              Leave blank to use the default recipients and template above. Fields support{' '}
              <span className="font-mono text-[#334155]">{'{reference}'}</span>,{' '}
              <span className="font-mono text-[#334155]">{'{section}'}</span>, and{' '}
              <span className="font-mono text-[#334155]">{'{status}'}</span>.
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {NOTIFICATION_TYPES.map((nt) => {
                const current = rules[nt.key] || {};
                return (
                  <div
                    key={nt.key}
                    className="p-3.5 rounded-[10px] bg-white border border-[#E2E8F0] grid gap-2.5"
                  >
                    <strong className="text-[13px] font-semibold text-[#0F172A]">{nt.label}</strong>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-[#334155]">
                      <span>Recipients (comma-separated)</span>
                      <input
                        data-clean=""
                        value={current.recipients || ''}
                        placeholder="Default recipients"
                        onChange={(e) =>
                          setRules({ ...rules, [nt.key]: { ...current, recipients: e.target.value } })
                        }
                        className={ADMIN_INPUT_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-[#334155]">
                      <span>Template</span>
                      <input
                        data-clean=""
                        value={current.template || ''}
                        placeholder="Default template"
                        onChange={(e) =>
                          setRules({ ...rules, [nt.key]: { ...current, template: e.target.value } })
                        }
                        className={ADMIN_INPUT_CLASS}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </details>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-3 border-t border-[#F1F5F9] flex flex-wrap items-center gap-2.5">
          <AdminButton type="submit" variant={action === 'cancel' ? 'danger' : 'primary'} size={section === 'locations' ? 'sm' : 'md'} loading={busy} disabled={!canConfirm}>
            {busy ? 'Saving…' : action === 'extend' ? 'Continue' : action === 'agreement' ? 'Upload agreement' : action === 'cancel' ? 'Confirm cancellation' : canIssuePaymentLink ? 'Confirm offline' : section === 'content' ? 'Save draft' : 'Save'}
          </AdminButton>
          {canIssuePaymentLink && (
            <AdminButton type="submit" value="razorpay" variant="outline" disabled={busy || !canConfirm}>
              Create Razorpay payment link
            </AdminButton>
          )}
          <AdminButton variant="secondary" size={section === 'locations' ? 'sm' : 'md'} onClick={cancel} disabled={busy}>
            Cancel
          </AdminButton>
        </div>
      </form>
    </AdminCard>
  );
}
