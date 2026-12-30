import { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { admin, human } from '../../../services/admin';
import {
  INDIAN_STATES,
  options as formOptions,
  show,
  type Filters,
  type Item,
  type ResponseData,
} from '../../../services/operations';
import { AdminPagination } from '../AdminPagination';
import { AdminSearchToolbar } from '../AdminSearchToolbar';
import { AdminSelect } from '../AdminSelect';
import { StatusBadge } from '../StatusBadge';
import { ownerFactGroups, readAdminFacts } from '../adminFacts';
import { formatMetricValue, formatShortDate } from '../adminUi';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import { AdminRecordPanel, AdminRecordTabs } from '../ui/AdminRecordTabs';
import { PartnerInvoiceReview } from './PartnerInvoiceReview';
import { AdminDataTable, type AdminColumn } from '../ui/AdminDataTable';
import { AdminFactList } from '../ui/AdminFactList';
import { InlineFactCard } from '../ui/InlineFactCard';
import { AdminSegmentedTabs, type SegmentedTabItem } from '../ui/AdminSegmentedTabs';
import {
  ADMIN_INPUT_CLASS,
  ADMIN_LABEL_CLASS,
  ADMIN_MONO_TAG_CLASS,
  ADMIN_TEXTAREA_CLASS,
  adminButtonClass,
} from '../ui/tokens';

export interface OwnersViewProps {
  data: ResponseData;
  row?: Item;
  path: string;
  filters: Filters;
  page: number;
  can: (k: string) => boolean;
  onFilter: (next: Filters) => void;
  onGo: (section: string, id?: string, filters?: Filters, action?: string, seed?: Partial<Item>) => void;
  onSelect: (r: Item) => void;
  onSave?: (body: Record<string, unknown>) => Promise<void>;
  onError?: (e: Error) => void;
}

const ACCOUNT_TABS: SegmentedTabItem[] = [
  { id: '', label: 'All Owners' },
  { id: 'active', label: 'Active' },
  { id: 'restricted', label: 'Restricted' },
  { id: 'inactive', label: 'Inactive' },
];

export function OwnerDetailView({
  row,
  choices,
  filters,
  can,
  onGo,
  onSave,
  onError,
}: {
  row: Item;
  choices?: ResponseData['choices'];
  filters: Filters;
  can: (k: string) => boolean;
  onGo: (section: string, id?: string, filters?: Filters, action?: string, seed?: Partial<Item>) => void;
  onSave?: (body: Record<string, unknown>) => Promise<void>;
  onError?: (e: Error) => void;
}) {
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);
  const [proofError, setProofError] = useState('');
  const [editingHeading, setEditingHeading] = useState<string | null>(null);
  const [lockedHeight, setLockedHeight] = useState<number>();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [confirmWarning, setConfirmWarning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const keyRef = useRef<{ payload: string; key: string } | null>(null);

  const statusValue = row.status ?? row.account;
  const phone = String(row.phone || row.mobile || '');
  const whatsappNumber = String(row.whatsapp || phone).replace(/\D/g, '');
  const title = String(row.full_name || row.name || row.reference || 'Owner profile');
  const subtitle = [
    row.reference && row.reference !== title ? row.reference : '',
    row.city,
  ]
    .filter(Boolean)
    .join(' · ');

  const hasPossibleMatches = Array.isArray(row.possible_matches) && row.possible_matches.length > 0;
  const files = Array.isArray(row.files) ? row.files : [];
  const entries = Array.isArray(row.entries) ? (row.entries as Item[]) : [];
  const history = Array.isArray(row.history) ? (row.history as Item[]) : [];
  const contactHistory = Array.isArray(row.contactHistory) ? (row.contactHistory as Item[]) : [];
  const profile = { ...row, full_name: row.full_name || row.name, mobile: phone };
  const isBusiness = row.owner_type === 'business' || Boolean(row.business_name);
  const linkedOwner = choices?.linked_to?.find(({ id }) => id === row.linked_to)?.label;
  const groups = [
    ...Object.entries(ownerFactGroups).map(([heading, fields]) => ({
      heading,
      editable: Boolean(onSave),
      fields: readAdminFacts(profile, fields.split(' ').filter((key) => isBusiness || !key.startsWith('business_')), true),
    })),
    {
      heading: 'Account',
      editable: Boolean(onSave),
      fields: readAdminFacts({
        ...row,
        account: row.account || row.status,
        linked_to: row.linked_to ? linkedOwner || 'Linked' : 'Not linked',
      }, [
        'account', 'verification', 'vehicles', 'created_at', 'notes',
        ...(row.linked_to || choices?.linked_to?.length ? [{ key: 'linked_to', label: 'Linked owner' }] : []),
      ], true),
    },
    {
      heading: 'Completed rental totals',
      editable: false,
      fields: can('finance') ? [
        { key: 'owner', label: 'Owner earnings' },
        { key: 'commission', label: 'Commission' },
        { key: 'payout', label: 'Payouts' },
      ].flatMap(({ key, label }) => row[key] == null ? [] : [{ label, value: show(key, row[key]) }]) : [],
    },
  ].filter(({ fields }) => fields.length > 0);

  const closeEditor = () => {
    setEditingHeading(null);
    setLockedHeight(undefined);
    setConfirmWarning(false);
    setSaveError('');
  };

  const startEdit = (heading: string, height: number | undefined) => {
    setSaveError('');
    setConfirmWarning(false);
    setLockedHeight(height);
    if (heading === 'Contact and ownership') {
      setDraft({
        full_name: String(row.full_name || row.name || ''),
        owner_type: String(row.owner_type || 'individual'),
        business_name: String(row.business_name || ''),
        business_contact: String(row.business_contact || ''),
        mobile: phone,
        whatsapp: String(row.whatsapp || ''),
        email: String(row.email || ''),
        contact_preference: String(row.contact_preference || 'phone'),
      });
    } else if (heading === 'Address') {
      setDraft({
        address: String(row.address || ''),
        city: String(row.city || ''),
        state: String(row.state || ''),
        pin: String(row.pin || ''),
      });
    } else if (heading === 'Account') {
      setDraft({
        account: String(row.account || row.status || 'active'),
        verification: String(row.verification || 'new'),
        linked_to: String(row.linked_to || ''),
        notes: String(row.notes || ''),
      });
    }
    setEditingHeading(heading);
  };

  async function submitSection(heading: string) {
    if (!onSave || saving) return;
    setSaveError('');

    const payload: Record<string, unknown> = {
      id: row.id,
      revision: row.revision,
      full_name: String(row.full_name || row.name || ''),
      mobile: phone,
      whatsapp: String(row.whatsapp || ''),
      email: String(row.email || ''),
      owner_type: String(row.owner_type || 'individual'),
      business_name: String(row.business_name || ''),
      business_contact: String(row.business_contact || ''),
      contact_preference: String(row.contact_preference || 'phone'),
      address: String(row.address || ''),
      city: String(row.city || ''),
      state: String(row.state || ''),
      pin: String(row.pin || ''),
      verification: String(row.verification || 'new'),
      account: String(row.account || row.status || 'active'),
      notes: String(row.notes || ''),
      linked_to: String(row.linked_to || ''),
      ...draft,
      reason: `Edited ${heading}`,
      ...(confirmWarning ? { confirm: true } : {}),
    };

    const serialized = JSON.stringify(payload);
    const key = keyRef.current?.payload === serialized ? keyRef.current.key : crypto.randomUUID();
    keyRef.current = { payload: serialized, key };

    setSaving(true);
    try {
      await onSave({ ...payload, key });
      keyRef.current = null;
      closeEditor();
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function renderSectionEditor(heading: string) {
    const update = (k: string, v: string) => setDraft((prev) => ({ ...prev, [k]: v }));
    const cityMap = new Map<string, string>();
    for (const c of choices?.city || []) cityMap.set(c.id, c.label);
    if (draft.city && !cityMap.has(draft.city)) cityMap.set(draft.city, draft.city);

    const stateSet = new Set(INDIAN_STATES.split('|'));
    if (draft.state) stateSet.add(draft.state);

    const needsConfirm = saveError.toLowerCase().includes('confirm to continue');

    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submitSection(heading);
        }}
      >
        {heading === 'Contact and ownership' && (
          <>
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Full name</span>
              <input
                required
                data-clean=""
                value={draft.full_name ?? ''}
                onChange={(e) => update('full_name', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </label>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Owner type</span>
              <AdminSelect
                ariaLabel="Owner type"
                value={draft.owner_type ?? 'individual'}
                onChange={(val) => update('owner_type', val)}
                options={formOptions.owner_type.split('|').map((v) => ({ id: v, label: human(v) }))}
              />
            </div>
            {(draft.owner_type === 'business' || Boolean(draft.business_name)) && (
              <>
                <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>Business name</span>
                  <input
                    data-clean=""
                    value={draft.business_name ?? ''}
                    onChange={(e) => update('business_name', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </label>
                <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>Business contact</span>
                  <input
                    data-clean=""
                    value={draft.business_contact ?? ''}
                    onChange={(e) => update('business_contact', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </label>
              </>
            )}
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Mobile (+91…)</span>
              <input
                required
                data-clean=""
                value={draft.mobile ?? ''}
                onChange={(e) => update('mobile', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </label>
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>WhatsApp (+91…)</span>
              <input
                data-clean=""
                value={draft.whatsapp ?? ''}
                onChange={(e) => update('whatsapp', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </label>
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Email</span>
              <input
                type="email"
                data-clean=""
                value={draft.email ?? ''}
                onChange={(e) => update('email', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </label>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Preferred contact</span>
              <AdminSelect
                ariaLabel="Preferred contact"
                value={draft.contact_preference ?? 'phone'}
                onChange={(val) => update('contact_preference', val)}
                options={formOptions.contact_preference.split('|').map((v) => ({ id: v, label: human(v) }))}
              />
            </div>
          </>
        )}

        {heading === 'Address' && (
          <>
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Street address</span>
              <textarea
                data-clean=""
                rows={2}
                value={draft.address ?? ''}
                onChange={(e) => update('address', e.target.value)}
                className={`resize-none overflow-y-auto ${ADMIN_TEXTAREA_CLASS}`}
              />
            </label>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>City</span>
              <AdminSelect
                ariaLabel="City"
                value={draft.city ?? ''}
                placeholder="Select city"
                onChange={(val) => update('city', val)}
                options={Array.from(cityMap, ([id, label]) => ({ id, label }))}
              />
            </div>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>State</span>
              <AdminSelect
                ariaLabel="State"
                value={draft.state ?? ''}
                placeholder="Select state"
                onChange={(val) => update('state', val)}
                options={Array.from(stateSet).map((s) => ({ id: s, label: s }))}
              />
            </div>
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>PIN code</span>
              <input
                data-clean=""
                value={draft.pin ?? ''}
                onChange={(e) => update('pin', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </label>
          </>
        )}

        {heading === 'Account' && (
          <>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Account</span>
              <AdminSelect
                ariaLabel="Account"
                value={draft.account ?? 'active'}
                onChange={(val) => update('account', val)}
                options={formOptions.account.split('|').map((v) => ({ id: v, label: human(v) }))}
              />
            </div>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Verification</span>
              <AdminSelect
                ariaLabel="Verification"
                value={draft.verification ?? 'new'}
                onChange={(val) => update('verification', val)}
                options={formOptions.verification.split('|').map((v) => ({ id: v, label: human(v) }))}
              />
            </div>
            {(choices?.linked_to?.length ?? 0) > 0 && (
              <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                <span>Linked owner</span>
                <AdminSelect
                  ariaLabel="Linked owner"
                  value={draft.linked_to ?? ''}
                  placeholder="Not linked"
                  onChange={(val) => update('linked_to', val)}
                  options={[{ id: '', label: 'Not linked' }, ...(choices?.linked_to || [])]}
                />
              </div>
            )}
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Notes</span>
              <textarea
                data-clean=""
                rows={3}
                value={draft.notes ?? ''}
                onChange={(e) => update('notes', e.target.value)}
                className={`resize-none overflow-y-auto ${ADMIN_TEXTAREA_CLASS}`}
              />
            </label>
            {(needsConfirm || confirmWarning) && (
              <label className="flex items-center gap-2 text-[12.5px] font-medium text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmWarning}
                  onChange={(e) => setConfirmWarning(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#3B82F6]/25"
                />
                <span>Confirm after reviewing warnings</span>
              </label>
            )}
          </>
        )}

        {saveError && (
          <div
            role="alert"
            className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-[12.5px] font-medium text-[#BE123C] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{saveError}</span>
          </div>
        )}

        <div className="flex items-center gap-2 pt-2 border-t border-[#F1F5F9]">
          <AdminButton
            type="submit"
            variant="primary"
            size="sm"
            loading={saving}
            disabled={saving}
            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
          >
            Save changes
          </AdminButton>
          <AdminButton variant="secondary" size="sm" disabled={saving} onClick={closeEditor}>
            Cancel
          </AdminButton>
        </div>
      </form>
    );
  }

  const openProof = (fileId: string) => {
    setProofError('');
    setLoadingFileId(fileId);
    admin<{ url: string }>('ops/proof', { id: fileId })
      .then((res) => {
        window.open(res.url, '_blank', 'noopener');
      })
      .catch((err: Error) => {
        setProofError(err.message);
        onError?.(err);
      })
      .finally(() => setLoadingFileId(null));
  };

  return (
    <div className="mvm-admin-clean flex flex-col gap-5">
      {hasPossibleMatches && (
        <div
          role="alert"
          className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-[12px] px-4 py-3.5 flex items-start gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold">Possible existing owner. Review before linking.</p>
            <p className="text-[12.5px] text-[#B45309] mt-0.5">
              {(row.possible_matches as unknown[]).length} potential duplicate{' '}
              {(row.possible_matches as unknown[]).length === 1 ? 'record' : 'records'} detected for this contact.
            </p>
          </div>
        </div>
      )}

      {proofError && (
        <div
          role="alert"
          className="bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] rounded-[12px] px-4 py-3 text-[13px] font-medium"
        >
          {proofError}
        </div>
      )}

      <AdminCard
        title={title}
        subtitle={subtitle || 'Vehicle Partner Profile'}
        icon={<Building2 className="w-4 h-4" />}
        badge={
          <div className="flex items-center gap-2 flex-wrap">
            {statusValue != null && <StatusBadge status={statusValue} />}
            {row.verification != null && (
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-0.5 rounded-full">
                Docs: <strong className="text-[#0F172A]">{human(String(row.verification))}</strong>
              </span>
            )}
          </div>
        }
        actions={
          <AdminButton
            variant="primary"
            size="sm"
            icon={<Pencil className="w-3.5 h-3.5" />}
            onClick={() => onGo('owners', String(row.id), filters, 'update')}
          >
            Edit
          </AdminButton>
        }
      >
        <div className="flex flex-col gap-5">
          {/* Contact & Cross-Navigation Strip */}
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {phone && (
              <a href={'tel:' + phone} data-clean="" className={adminButtonClass('secondary', 'sm')}>
                <Phone className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <span>Call</span>
              </a>
            )}
            {whatsappNumber && (
              <a
                href={
                  'https://wa.me/' +
                  whatsappNumber +
                  '?text=' +
                  encodeURIComponent('Regarding ' + String(row.reference || row.full_name || row.id))
                }
                target="_blank"
                rel="noreferrer"
                data-clean=""
                className={adminButtonClass('secondary', 'sm')}
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
                <span>WhatsApp</span>
                <ExternalLink className="w-3 h-3 text-[#64748B]" aria-hidden="true" />
              </a>
            )}
            {row.email ? (
              <a
                href={'mailto:' + String(row.email)}
                data-clean=""
                className={adminButtonClass('secondary', 'sm')}
              >
                <Mail className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <span>Email</span>
              </a>
            ) : null}

            {(can('fleet') || can('vehicles')) && (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<Truck className="w-3.5 h-3.5" />}
                onClick={() => onGo('fleet', undefined, { owner_id: row.id })}
              >
                Vehicles
              </AdminButton>
            )}
            {can('bookings') && (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<CalendarCheck className="w-3.5 h-3.5" />}
                onClick={() => onGo('bookings', undefined, { owner_id: row.id })}
              >
                Bookings
              </AdminButton>
            )}
            {can('enquiries') && (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<MessageSquare className="w-3.5 h-3.5" />}
                onClick={() => onGo('enquiries', undefined, { owner_id: row.id })}
              >
                Enquiries
              </AdminButton>
            )}
            {can('finance') && (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<Wallet className="w-3.5 h-3.5" />}
                onClick={() => onGo('finance', undefined, { owner_id: row.id })}
              >
                Finance
              </AdminButton>
            )}
            {can('activity') && (
              <AdminButton
                variant="ghost"
                size="sm"
                icon={<History className="w-3.5 h-3.5" />}
                onClick={() => onGo('activity', undefined, { record: row.id })}
              >
                Activity history
              </AdminButton>
            )}
          </div>

          <AdminRecordTabs
            key={row.id}
            label="Owner sections"
            disabled={saving}
            onChange={closeEditor}
            tabs={[
              { id: 'details', label: 'Details' },
              { id: 'documents', label: 'Documents' },
              ...(can('finance') ? [{ id: 'finance', label: 'Finance' }] : []),
              ...(can('finance') && can('documents') ? [{ id: 'invoices', label: 'Partner invoices' }] : []),
              { id: 'activity', label: 'Activity' },
            ]}
          >
            <AdminRecordPanel id="details">
              <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
                {groups.filter(({ heading }) => heading !== 'Completed rental totals').map(({ heading, editable, fields }) => (
                  <InlineFactCard
                    key={heading}
                    title={heading}
                    isEditing={editingHeading === heading}
                    lockedHeight={lockedHeight}
                    canEdit={editable}
                    inset
                    disabled={saving}
                    onEdit={(height) => startEdit(heading, height)}
                    onCancel={closeEditor}
                    editor={renderSectionEditor(heading)}
                  >
                    <AdminFactList fields={fields} columns />
                  </InlineFactCard>
                ))}
              </div>
            </AdminRecordPanel>
            <AdminRecordPanel id="documents">
              {files.length > 0 ? (
                <AdminCard
                  title="Verification & Proof Files"
                  subtitle={`${files.length} attached ${files.length === 1 ? 'document' : 'documents'}`}
                  icon={<FileText className="w-4 h-4" />}
                >
                  <div className="flex flex-wrap gap-2.5">
                    {files.map((file) => (
                      <AdminButton
                        key={file.id}
                        variant="secondary"
                        size="sm"
                        loading={loadingFileId === file.id}
                        icon={<FileText className="w-3.5 h-3.5 text-blue-600" />}
                        iconRight={<ExternalLink className="w-3 h-3 text-[#64748B]" />}
                        onClick={() => openProof(file.id)}
                      >
                        View {file.purpose}
                      </AdminButton>
                    ))}
                  </div>
                </AdminCard>
              ) : <p className="text-sm text-slate-600">No files attached.</p>}
            </AdminRecordPanel>

            {can('finance') && (
              <AdminRecordPanel id="finance">
                {groups.filter(({ heading }) => heading === 'Completed rental totals').map(({ heading, fields }) => (
                  <section key={heading} className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <h4 className="text-sm font-semibold text-slate-900">{heading}</h4>
                    <AdminFactList fields={fields} />
                  </section>
                ))}
                {entries.length > 0 ? (
                  <AdminCard
                    title="Financial Entries"
                    subtitle="Click any transaction to open its finance record"
                    icon={<Wallet className="w-4 h-4" />}
                    padding="none"
                  >
                    <div className="divide-y divide-[#F1F5F9]">
                      {entries.map((entry, idx) => (
                        <button
                          key={entry.id || idx}
                          type="button"
                          data-clean=""
                          onClick={() => onGo('finance', entry.id)}
                          className="w-full px-4 sm:px-5 py-3 text-left flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                            <span className={ADMIN_MONO_TAG_CLASS}>{String(entry.reference || entry.id)}</span>
                            <span className="text-[13px] font-medium text-[#0F172A]">{show('kind', entry.kind)}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-[13px] font-semibold text-[#0F172A] tabular-nums">
                              {show('amount', entry.amount)}
                            </span>
                            <StatusBadge status={entry.status} />
                            <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </AdminCard>
                ) : <p className="text-sm text-slate-600">No financial entries recorded.</p>}
              </AdminRecordPanel>
            )}
            {can('finance') && can('documents') && <AdminRecordPanel id="invoices" lazy>
              <PartnerInvoiceReview ownerId={String(row.id)} />
            </AdminRecordPanel>}
            <AdminRecordPanel id="activity">
              {(history.length > 0 || contactHistory.length > 0) ? (
                <AdminCard
                  title="Partner Activity Log"
                  subtitle="Recorded changes and audit events"
                  icon={<History className="w-4 h-4" />}
                  padding="none"
                >
                  <div className="divide-y divide-[#F1F5F9]">
                    {(contactHistory.length ? contactHistory : history).map((item, idx) => (
                      <div key={idx} className="px-4 sm:px-5 py-3 text-[13px] text-[#334155]">
                        {contactHistory.length ? (
                          <>
                            <p className="break-words text-xs text-slate-500">
                              {[formatShortDate(item.created_at), item.admin].filter(Boolean).map(String).join(' · ')}
                            </p>
                            {item.reason ? <p className="mt-1 break-words font-medium">{String(item.reason)}</p> : null}
                            {item.notes ? <p className="mt-1 whitespace-pre-wrap break-words">{String(item.notes)}</p> : null}
                          </>
                        ) : show('history', item)}
                      </div>
                    ))}
                  </div>
                </AdminCard>
              ) : <p className="text-sm text-slate-600">No activity recorded.</p>}
            </AdminRecordPanel>
          </AdminRecordTabs>
        </div>
      </AdminCard>
    </div>
  );
}

export function OwnersView({
  data,
  row,
  path,
  filters,
  page,
  can,
  onFilter,
  onGo,
  onSelect,
  onSave,
  onError,
}: OwnersViewProps) {
  if (row) {
    return (
      <OwnerDetailView
        row={row}
        choices={data.choices}
        filters={filters}
        can={can}
        onGo={onGo}
        onSave={onSave}
        onError={onError}
      />
    );
  }

  const report = Boolean(filters.report);
  const allMetrics = (data.metrics || []).filter((metric) => metric.label === 'Total owners');
  const currentAccount = filters.account || '';

  const columns: AdminColumn<Item>[] = [
    {
      key: 'owner',
      header: 'Partner & Reference',
      render: (r) => {
        const displayName = String(r.full_name || r.name || '—');
        const hasMatch = Array.isArray(r.possible_matches) && r.possible_matches.length > 0;
        return (
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
              {hasMatch && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-[11px] font-medium">
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  Possible match
                </span>
              )}
            </div>
            <p className="text-[13.5px] font-semibold text-[#0F172A] mt-1 truncate">{displayName}</p>
            {r.business_name ? (
              <p className="text-[12px] text-[#64748B] truncate">{String(r.business_name)}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'type',
      header: 'Type & Fleet',
      hideOnMobile: true,
      render: (r) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] font-medium text-[#0F172A]">
            {r.owner_type ? human(String(r.owner_type)) : 'Partner'}
          </span>
          <span className="text-[12px] text-[#64748B] tabular-nums">
            {r.vehicles != null
              ? `${r.vehicles} ${Number(r.vehicles) === 1 ? 'vehicle' : 'vehicles'}`
              : '—'}
          </span>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact & City',
      render: (r) => {
        const phone = r.phone || r.mobile;
        return (
          <div className="min-w-0">
            <p className="font-mono text-[12.5px] text-[#0F172A] tabular-nums">
              {phone ? String(phone) : '—'}
            </p>
            <p className="text-[12px] text-[#64748B] truncate">
              {[r.city, r.email].filter(Boolean).map(String).join(' · ') || '—'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Verification & Account',
      render: (r) => {
        const accountStatus = r.account || r.status || 'active';
        return (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge status={accountStatus} />
            {r.verification ? (
              <span className="text-[11.5px] text-[#64748B]">
                Docs: <strong className="text-[#334155]">{human(String(r.verification))}</strong>
              </span>
            ) : r.created_at ? (
              <span className="text-[11.5px] text-[#64748B] tabular-nums">
                Joined {formatShortDate(r.created_at)}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'open',
      header: '',
      align: 'right',
      render: (r) => (
        <AdminButton
          variant="outline"
          size="xs"
          iconRight={<ArrowRight className="w-3.5 h-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(r);
          }}
        >
          Open
        </AdminButton>
      ),
    },
  ];

  return (
    <div className="mvm-admin-clean min-w-0 flex flex-col gap-4">
      <AdminSegmentedTabs
        items={ACCOUNT_TABS}
        value={currentAccount}
        ariaLabel="Filter owners by account status"
        onChange={(account) => onFilter({ ...filters, account, page: '0' })}
      />

      <AdminSearchToolbar key={path} label="owners" filters={filters} onFilter={onFilter} />

      {report && allMetrics.length > 0 && (
        <AdminCard title="Owner Metrics" icon={<Users className="w-4 h-4" />}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {allMetrics.map((m) => {
              const selected = filters.metric === m.label;
              return (
                <button
                  key={m.label}
                  type="button"
                  data-clean=""
                  onClick={() => onFilter({ ...filters, metric: m.label, page: '0' })}
                  className={`text-left rounded-[10px] px-3.5 py-3 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/35 ${
                    selected
                      ? 'bg-blue-700 text-white border-blue-700 hover:bg-blue-800 shadow-[0_1px_2px_rgba(29,78,216,0.24)]'
                      : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:bg-white hover:border-blue-300'
                  }`}
                >
                  <span className={`block text-[12px] font-medium ${selected ? 'text-blue-100' : 'text-[#64748B]'}`}>
                    {m.label}
                  </span>
                  <strong className="block font-mono text-[20px] font-semibold mt-1 tabular-nums">
                    {formatMetricValue(m)}
                  </strong>
                </button>
              );
            })}
          </div>
        </AdminCard>
      )}

      <AdminCard
        title={filters.metric || 'Owner Directory'}
        subtitle="Vehicle partners, verification status, and linked fleet accounts"
        icon={<UserCheck className="w-4 h-4" />}
        badge={
          <span className="font-mono text-[12px] font-medium text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 tabular-nums">
            {data.count} {data.count === 1 ? 'owner' : 'owners'}
          </span>
        }
        padding="none"
        footer={
          <AdminPagination
            page={page}
            count={data.count}
            onPageChange={(nextPage) => onFilter({ ...filters, page: String(nextPage) })}
          />
        }
      >
        <AdminDataTable
          columns={columns}
          rows={data.rows}
          rowKey={(r) => String(r.id)}
          onRowClick={onSelect}
          ariaLabel="Vehicle owners directory"
          emptyState={{
            icon: <Users className="w-5 h-5" />,
            title: report && !filters.metric ? 'Select a metric to view owners' : 'No matching owners',
            description:
              report && !filters.metric
                ? 'Choose any owner metric card above to inspect matching partner accounts.'
                : 'Adjust your account status tab or search filters to view other owners.',
          }}
          mobileRender={(r) => {
            const displayName = String(r.full_name || r.name || '—');
            const phone = r.phone || r.mobile;
            return (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
                    <p className="text-[14px] font-semibold text-[#0F172A] mt-1.5 truncate">{displayName}</p>
                    {r.business_name ? (
                      <p className="text-[12px] text-[#64748B] truncate">{String(r.business_name)}</p>
                    ) : null}
                  </div>
                  <StatusBadge status={r.account || r.status || 'active'} />
                </div>

                <div className="flex items-center justify-between gap-3 text-[12.5px] text-[#64748B]">
                  <span className="font-mono text-[#0F172A] tabular-nums">
                    {[phone, r.city].filter(Boolean).map(String).join(' · ') || '—'}
                  </span>
                  {r.vehicles != null && (
                    <span className="tabular-nums">
                      {String(r.vehicles)} {Number(r.vehicles) === 1 ? 'vehicle' : 'vehicles'}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11.5px] text-[#64748B]">
                    {r.verification ? `Docs: ${human(String(r.verification))}` : formatShortDate(r.created_at)}
                  </span>
                  <AdminButton
                    variant="outline"
                    size="xs"
                    iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(r);
                    }}
                  >
                    Open
                  </AdminButton>
                </div>
              </div>
            );
          }}
        />
      </AdminCard>
    </div>
  );
}
