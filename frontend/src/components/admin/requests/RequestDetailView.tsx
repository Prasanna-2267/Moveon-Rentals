import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Clock,
  ExternalLink,
  Eye,
  FileEdit,
  History,
  Image as ImageIcon,
  Link2,
  MessageSquarePlus,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { admin, human, money, type Detail } from '../../../services/admin';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import type { DetailField } from '../ui/AdminDetailGrid';
import { AdminFactList } from '../ui/AdminFactList';
import { AdminRecordPanel, AdminRecordTabs } from '../ui/AdminRecordTabs';
import { StatusBadge } from '../StatusBadge';
import { ADMIN_LABEL_CLASS, ADMIN_SHADOWS, ADMIN_TEXTAREA_CLASS } from '../ui/tokens';
import { PublishReviewModal } from './PublishReviewModal';
import { RequestPricingCard } from './RequestPricingCard';
import { answersWithDefaults, caption, prefill, sections } from '../../listing/model';
import { VehicleEditor, type VehicleEditScope } from '../../VehicleEditor';
import { adaptRental, type Published } from '../../../services/catalogue';
import { VehicleDetailsContent } from '../../../pages/VehicleDetailsPage';
import { EMPTY_FACT, ownerFactGroups, readAdminFacts } from '../adminFacts';
import { useDirectory } from '../../../services/directory';
import { equipmentInfo } from '../../../services/equipment';

type Save = (action: string, extra?: Record<string, unknown>) => Promise<boolean>;

const TRANSITION_LABELS: Record<string, string> = {
  under_review: 'Start review',
  approved: 'Approve',
  rejected: 'Reject',
  more_info_required: 'Request more information',
  published: 'Publish',
  inactive: 'Deactivate',
  archived: 'Archive',
  deleted: 'Delete listing',
};

interface PreviewData extends Omit<Published, 'photos'> {
  photos: { id: string; url: string; cover: boolean }[];
}

const rentalGroup = 'Rental types and availability';
const vehicleGroups: Record<string, string> = {
  'Vehicle overview': 'category manufacture_year condition',
  'Dimensions and layout': 'length width height dimension_unit weight_kg',
  'Kitchen and equipment': 'equipment equipment_other serving_windows exclusions excluded_appliances',
  [rentalGroup]: 'preferred_periods available_from',
  'Public description': 'title summary description',
};
// Keep existing admin controls and legacy data available through the editors.
const legacyEditFields: Record<string, string> = {
  'Vehicle overview': 'style make_model ownership registration_applicable registration_number operational operational_explanation inspection inspection_locality defects maintenance special_conditions additional_info',
  'Dimensions and layout': 'interior_layout seating seating_description restrictions',
  'Kitchen and equipment': 'equipment_condition equipment_notes electrical power_sources voltage generator_kva outlets electrical_notes fresh_tank fresh_litres waste_tank waste_litres external_water drainage water_notes',
};
const rentalEditFields = 'availability availability_notes min_duration min_unit max_duration max_unit negotiable taxes setup_paise other_charges event_use business_use city pickup_address pin delivery pickup delivery_radius_km delivery_charge delivery_paise';

function FactGroups({ data, groups, fieldDefinitions, extraFields, wideGroup, activeGroup, activeTitle, lockedHeight, isEditorBusy, onEdit, onCancelEdit, renderInlineEditor, canEdit }: {
  data: object;
  groups: Record<string, string>;
  fieldDefinitions: ReturnType<typeof listingFactFields>;
  extraFields?: Record<string, DetailField[]>;
  wideGroup?: string;
  activeGroup?: string;
  activeTitle?: string;
  lockedHeight?: number;
  isEditorBusy?: boolean;
  onEdit?: (title: string, fields: string[], height: number | undefined) => void;
  onCancelEdit?: () => void;
  renderInlineEditor?: () => ReactNode;
  canEdit?: (title: string) => boolean;
}) {
  const record = data as Record<string, unknown>;
  const directory = useDirectory();
  const displayRecord = Array.isArray(record.equipment)
    ? { ...record, equipment: record.equipment.map((key) => equipmentInfo(String(key), directory?.equipment).label).join(', ') || 'None' }
    : record;
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const sections = Object.entries(groups).map(([title, keys]) => {
    const fieldKeys = keys.split(' ');
    const fields = readAdminFacts(displayRecord, fieldKeys.flatMap((key) => {
      const field = fieldDefinitions.get(key);
      return field ? [field] : [];
    }), true);
    return { title, fieldKeys, fields: [...fields, ...(extraFields?.[title] ?? [])] };
  });
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      {sections.filter(({ fields, title }) => fields.length || (onEdit && (canEdit?.(title) ?? true))).map(({ title, fieldKeys, fields }) => {
        const isEditing = Boolean(activeTitle === title && activeGroup !== 'photos' && activeGroup !== 'documents' && renderInlineEditor);
        return (
          <section
            key={title}
            ref={(el) => { sectionRefs.current[title] = el; }}
            style={isEditing && lockedHeight ? { height: lockedHeight } : undefined}
            className={`${title === wideGroup ? 'md:col-span-2 ' : ''}${
              isEditing
                ? 'min-w-0 flex flex-col overflow-hidden rounded-xl border border-[#93C5FD] bg-white px-4 py-3 shadow-sm'
                : 'min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3'
            }`}
            aria-label={title}
          >
            <div className={`shrink-0 flex items-center justify-between gap-2 ${isEditing ? 'pb-2 border-b border-slate-200' : ''}`}>
              <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
              {isEditing ? (
                <AdminButton
                  variant="ghost"
                  size="xs"
                  aria-label={`Close ${title} editor`}
                  disabled={isEditorBusy}
                  onClick={onCancelEdit}
                  icon={<X className="h-3.5 w-3.5" />}
                />
              ) : (
                onEdit && (canEdit?.(title) ?? true) && (
                  <AdminButton
                    variant="ghost"
                    size="xs"
                    aria-label={`Edit ${title}`}
                    disabled={isEditorBusy}
                    onClick={() => {
                      const height = sectionRefs.current[title]?.getBoundingClientRect().height;
                      onEdit(title, fieldKeys, height ? Math.round(height) : undefined);
                    }}
                    icon={<Pencil className="h-3.5 w-3.5" />}
                  />
                )
              )}
            </div>
            {isEditing ? (
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-3 pr-1 admin-dropdown-scroll">
                {renderInlineEditor?.()}
              </div>
            ) : fields.length ? (
              <AdminFactList fields={fields} columns={title !== wideGroup} />
            ) : (
              <p className="mt-2 text-sm text-slate-600">No details recorded.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

function listingFactFields(pages: ReturnType<typeof sections>, group: 'vehicle' | 'owner') {
  const prefix = group + '.';
  return new Map(pages.flat().flatMap(({ fields }) => fields).filter(({ path }) => path.startsWith(prefix))
    .map(({ path, label, type }) => {
      const key = path.slice(prefix.length);
      return [key, { key, label, useCaption: type === 'select' || type === 'yesno' }] as const;
    }));
}

function computeMenuPosition(trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom - 12;
  const opensAbove = spaceBelow < 240 && rect.top > spaceBelow;
  return {
    right: Math.max(8, window.innerWidth - rect.right),
    top: opensAbove ? undefined : rect.bottom + 6,
    bottom: opensAbove ? window.innerHeight - rect.top + 6 : undefined,
  };
}

export function RequestDetailView({
  d,
  busy,
  error,
  access,
  save,
  onUpdated,
  fail,
  fleetLinks,
}: {
  d: Detail;
  busy: boolean;
  error: string;
  access: string[];
  save: Save;
  onUpdated: (detail: Detail) => void;
  fail: (message: string) => void;
  fleetLinks?: ReactNode;
}) {
  const [tab, setTab] = useState('details');
  const [actionsOpen, setActionsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; right: number }>({ right: 16 });
  const actionsTriggerRef = useRef<HTMLButtonElement>(null);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const [reasonTarget, setReasonTarget] = useState<'rejected' | 'more_info_required' | null>(null);
  const [reason, setReason] = useState('');
  const reasonInputRef = useRef<HTMLInputElement>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [photoEdit, setPhotoEdit] = useState<{ savedAt: string | undefined; photos: string[] }>();
  const [note, setNote] = useState('');
  const [editScope, setEditScope] = useState<VehicleEditScope | { title: string; group: 'public' }>();
  const [lockedHeight, setLockedHeight] = useState<number>();
  const [editorBusy, setEditorBusy] = useState(false);
  const [showEditorError, setShowEditorError] = useState(false);
  const showPreview = tab === 'preview';
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [previewError, setPreviewError] = useState('');
  const photosCardRef = useRef<HTMLElement>(null);
  const docsCardRef = useRef<HTMLElement>(null);

  const l = d.listing;
  const simplified = l.submission_version === 2;
  const closedListing = ['archived', 'deleted'].includes(l.status);
  const canEditOwner = !closedListing && ['owners', 'documents', 'finance'].every((right) => access.includes(right));
  const canEditSpecs = canEditOwner && access.includes('pricing');
  const documents = d.files.filter((f) => f.kind === 'document');
  const photoFiles = d.files.filter((f) => f.kind === 'photo');
  const savedAt = d.publicationDraft?.savedAt;
  const photoSelection = photoEdit && photoEdit.savedAt === savedAt
    ? photoEdit.photos
    : d.publicationDraft?.photos ?? photoFiles.filter((file) => file.approved_by).map((file) => file.id);
  const photos = photoSelection.filter((id) => photoFiles.some((file) => file.id === id));

  function reorderPhoto(from: number, to: number) {
    const ids = photoFiles.map((x) => x.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    save('photo_order', { order: ids });
  }

  useEffect(() => {
    if (!showPreview) return;
    let live = true;
    admin<PreviewData>('requests/' + l.id + '/preview')
      .then((result) => {
        if (!live) return;
        setPreview(result);
        setPreviewError('');
      })
      .catch((error: Error) => { if (live) setPreviewError(error.message); });
    return () => { live = false; };
  }, [showPreview, l.id, l.revision]);

  const closeEditor = () => {
    setShowEditorError(false);
    setEditScope(undefined);
    setLockedHeight(undefined);
  };
  const openEditor = (nextScope: VehicleEditScope | { title: string; group: 'public' }, height: number | undefined) => {
    setShowEditorError(false);
    setLockedHeight(height);
    setEditScope(nextScope);
  };
  function renderEditor() {
    if (!editScope) return null;
    if (editScope.group !== 'public')
      return <VehicleEditor inline id={l.id} scope={editScope} cancel={closeEditor} onBusyChange={setEditorBusy}
        done={(updated) => { onUpdated(updated); closeEditor(); }} />;
    return (
      <form className="grid gap-3" onSubmit={async (event) => {
        event.preventDefault();
        setShowEditorError(false);
        if (await save('edit', Object.fromEntries(new FormData(event.currentTarget)))) closeEditor();
        else setShowEditorError(true);
      }}>
        {(['title', 'summary', 'description'] as const).map((key) => (
          <label key={key} className={ADMIN_LABEL_CLASS}>
            {human(key)}
            <textarea required data-clean="" name={key} rows={key === 'description' ? 4 : 2}
              defaultValue={l[key]} className={`mt-1 block resize-none overflow-y-auto ${ADMIN_TEXTAREA_CLASS}`} />
          </label>
        ))}
        {showEditorError && error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex gap-2 pt-1">
          <AdminButton type="submit" size="sm" variant="primary" loading={busy} disabled={busy}>Save details</AdminButton>
          <AdminButton size="sm" disabled={busy} onClick={closeEditor}>Cancel</AdminButton>
        </div>
      </form>
    );
  }

  async function openDocument(id: string) {
    const win = window.open('about:blank', '_blank');
    if (!win) return fail('Allow popups to view documents.');
    win.opener = null;
    try {
      win.location.replace((await admin<{ url: string }>('links/' + id, {})).url);
    } catch (e) {
      win.close();
      fail((e as Error).message);
    }
  }

  const answers = answersWithDefaults(prefill({ vehicle: { ...l }, owner: d.owner, rates: {} }));
  const equipment = Array.isArray(answers['vehicle.equipment']) ? answers['vehicle.equipment'] : undefined;
  const pages = sections(answers, [], undefined, equipment);
  const vehicleFields = listingFactFields(pages, 'vehicle');
  vehicleFields.delete('deposit_paise');
  if (!access.includes('finance')) {
    for (const key of ['deposit_paise', 'setup_paise', 'delivery_paise', 'other_charges', 'taxes', 'negotiable', 'delivery_charge']) {
      vehicleFields.delete(key);
    }
  }
  if (!access.includes('documents')) vehicleFields.delete('registration_number');
  const scopedVehicleGroups = Object.fromEntries(Object.entries(vehicleGroups).map(([title, keys]) => {
    const additional = title === rentalGroup ? rentalEditFields : simplified ? undefined : legacyEditFields[title];
    return [title, additional ? `${keys} ${additional}` : keys];
  }));
  const offeredPeriods = ['daily', 'weekly', 'monthly', 'event'].filter((period) =>
    !simplified || answers['vehicle.preferred_periods']?.includes(period) || d.rates.some((rate) => rate.period === period),
  );
  const rentalRates = access.includes('finance') ? offeredPeriods.map((period) => {
    const rate = d.rates.find((entry) => entry.period === period);
    return {
      label: `${human(period)} owner rate`,
      value: rate?.owner_paise != null ? money(Number(rate.owner_paise)) : rate?.quote_required ? 'Quote required' : EMPTY_FACT,
    };
  }) : [];

  const isPhotosEditing = editScope?.group === 'photos';
  const isDocsEditing = editScope?.group === 'documents';
  const isAnyEditorBusy = busy || editorBusy;
  const hasWorkflowActions = d.transitions.length > 0 || d.canSavePublicationDraft;

  function handleWorkflowAction(action: string) {
    setActionsOpen(false);
    if (action === 'rejected' || action === 'more_info_required') {
      setReason('');
      setReasonTarget(action);
      return;
    }
    if (action === 'published') {
      setShowPublishModal(true);
      return;
    }
    if (action === 'deleted' && !confirm('Delete this listing? It will only be visible in Moveon’s Deleted listings.')) return;
    if (['archived', 'inactive'].includes(action)) {
      const label = TRANSITION_LABELS[action] ?? human(action);
      if (!confirm(label + ' this vehicle?')) return;
    }
    void save(action, { photos, reason: '' });
  }

  useEffect(() => {
    if (!actionsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!actionsTriggerRef.current?.contains(target) && !actionsMenuRef.current?.contains(target)) {
        setActionsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActionsOpen(false);
        actionsTriggerRef.current?.focus();
      }
    };
    const reposition = () => {
      const trigger = actionsTriggerRef.current;
      if (!trigger) return;
      setMenuPos(computeMenuPosition(trigger));
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [actionsOpen]);

  useEffect(() => {
    if (!reasonTarget) return;
    reasonInputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        setReasonTarget(null);
        setReason('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reasonTarget, busy]);

  useEffect(() => {
    if (!editScope) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !isAnyEditorBusy) {
        setShowEditorError(false);
        setEditScope(undefined);
        setLockedHeight(undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editScope, isAnyEditorBusy]);

  return (
    <div className="mvm-admin-clean flex flex-col gap-5">
      <AdminCard padding="sm" ariaLabel="Listing summary and workflow actions">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[17px] font-semibold text-[#0F172A] tracking-[-0.015em]">
                  {l.title}
                </h2>
                <StatusBadge status={l.status} />
                {d.publicationDraft && (
                  <span
                    role="status"
                    className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-medium text-[#64748B] tabular-nums"
                  >
                    Draft saved {new Date(d.publicationDraft.savedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </span>
                )}
              </div>
              <p className="text-[12px] text-[#64748B] mt-0.5 font-mono tabular-nums">
                {l.reference} · {l.city}
              </p>
            </div>

            {hasWorkflowActions && (
              <div className="ml-auto shrink-0">
                <button
                  ref={actionsTriggerRef}
                  type="button"
                  data-clean=""
                  disabled={busy}
                  aria-haspopup="menu"
                  aria-expanded={actionsOpen}
                  onClick={() => {
                    if (actionsOpen) {
                      setActionsOpen(false);
                      return;
                    }
                    if (actionsTriggerRef.current) {
                      setMenuPos(computeMenuPosition(actionsTriggerRef.current));
                    }
                    setActionsOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[8px] border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/35 disabled:opacity-45 disabled:pointer-events-none transition-colors"
                >
                  <span>Actions</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#64748B] transition-transform duration-150 ${actionsOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {actionsOpen &&
                  createPortal(
                    <div
                      ref={actionsMenuRef}
                      role="menu"
                      aria-label="Listing workflow actions"
                      style={{ top: menuPos.top, bottom: menuPos.bottom, right: menuPos.right }}
                      className={`mvm-admin-clean fixed z-50 min-w-[220px] rounded-[10px] border border-[#E2E8F0] bg-white p-1.5 ${ADMIN_SHADOWS.popover}`}
                    >
                      {d.canSavePublicationDraft && (
                        <button
                          type="button"
                          data-clean=""
                          role="menuitem"
                          disabled={busy}
                          onClick={() => {
                            setActionsOpen(false);
                            void save('save_publication_draft', { photos });
                          }}
                          className="w-full flex items-center gap-2 rounded-[7px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-45 transition-colors"
                        >
                          <FileEdit className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                          <span>Save as draft</span>
                        </button>
                      )}

                      {d.canSavePublicationDraft && d.transitions.length > 0 && (
                        <div className="my-1 border-t border-[#F1F5F9]" role="separator" />
                      )}

                      {d.transitions.map((action) => {
                        const label = TRANSITION_LABELS[action] ?? human(action);
                        const isDanger = ['rejected', 'archived', 'deleted'].includes(action);
                        const isPublish = action === 'published';
                        return (
                          <button
                            key={action}
                            type="button"
                            data-clean=""
                            role="menuitem"
                            disabled={busy}
                            onClick={() => handleWorkflowAction(action)}
                            className={`w-full flex items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-left text-[12.5px] transition-colors disabled:opacity-45 ${
                              isDanger
                                ? 'font-medium text-[#BE123C] hover:bg-[#FFF1F2]'
                                : isPublish
                                  ? 'font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF]'
                                  : 'font-medium text-[#0F172A] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>,
                    document.body,
                  )}
              </div>
            )}
          </div>

          {reasonTarget && d.transitions.includes(reasonTarget) && (
            <form
              role="region"
              aria-label={reasonTarget === 'rejected' ? 'Rejection reason' : 'More information request reason'}
              onSubmit={async (e) => {
                e.preventDefault();
                const trimmed = reason.trim();
                if (!trimmed || busy) return;
                const ok = await save(reasonTarget, { photos, reason: trimmed });
                if (ok) {
                  setReason('');
                  setReasonTarget(null);
                }
              }}
              className="pt-2.5 border-t border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center gap-2"
            >
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <span
                  className={`shrink-0 text-[11.5px] font-semibold px-2 py-0.5 rounded-[6px] border ${
                    reasonTarget === 'rejected'
                      ? 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
                      : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                  }`}
                >
                  {reasonTarget === 'rejected' ? 'Reject' : 'More info'}
                </span>
                <input
                  ref={reasonInputRef}
                  aria-label="Decision reason"
                  title="The owner can see this reason in the partner portal."
                  data-clean=""
                  placeholder={
                    reasonTarget === 'rejected'
                      ? 'Enter reason for rejecting this listing…'
                      : 'Describe what information or corrections are needed…'
                  }
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={busy}
                  className="my-0 h-8 w-full flex-1 min-w-[200px] rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:bg-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#3B82F6]/20 transition-colors"
                />
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <AdminButton
                  type="submit"
                  variant={reasonTarget === 'rejected' ? 'danger' : 'primary'}
                  size="sm"
                  disabled={!reason.trim() || busy}
                  loading={busy}
                >
                  {reasonTarget === 'rejected' ? 'Confirm Reject' : 'Confirm Request'}
                </AdminButton>
                <AdminButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setReasonTarget(null);
                    setReason('');
                  }}
                >
                  Cancel
                </AdminButton>
              </div>
            </form>
          )}

          {fleetLinks && (
            <div className="pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center gap-1.5">
              {fleetLinks}
            </div>
          )}
        </div>
      </AdminCard>

      <AdminCard padding="sm">
        <AdminRecordTabs
          label="Listing sections"
          tabs={[
            { id: 'details', label: 'Details' },
            { id: 'owner', label: 'Owner' },
            { id: 'photos', label: 'Photos' },
            { id: 'documents', label: 'Documents' },
            { id: 'pricing', label: 'Pricing' },
            { id: 'activity', label: 'Notes & history' },
            { id: 'preview', label: 'Public preview' },
          ]}
          disabled={isAnyEditorBusy}
          onChange={(nextTab) => {
            closeEditor();
            if (nextTab === 'preview') {
              setPreview(null);
              setPreviewError('');
            }
            setTab(nextTab);
          }}
        >
          <AdminRecordPanel id="details">
            <FactGroups
              data={l}
              groups={scopedVehicleGroups}
              fieldDefinitions={vehicleFields}
              extraFields={{ [rentalGroup]: rentalRates }}
              wideGroup="Public description"
              activeGroup={editScope?.group}
              activeTitle={editScope?.group === 'vehicle' || editScope?.group === 'public' ? editScope.title : undefined}
              lockedHeight={lockedHeight}
              isEditorBusy={isAnyEditorBusy}
              onCancelEdit={closeEditor}
              renderInlineEditor={renderEditor}
              canEdit={(title) => !closedListing && (title === 'Public description' || canEditSpecs)}
              onEdit={(title, keys, height) => {
                if (title === 'Public description') {
                  openEditor({ title, group: 'public' }, height);
                  return;
                }
                openEditor({
                  title, group: 'vehicle',
                  fields: keys.map((key) => 'vehicle.' + key),
                  rates: keys.includes('preferred_periods'),
                }, height);
              }}
            />
          </AdminRecordPanel>

          <AdminRecordPanel id="owner">
            <FactGroups
              data={d.owner}
              groups={ownerFactGroups}
              fieldDefinitions={listingFactFields(pages, 'owner')}
              activeGroup={editScope?.group}
              activeTitle={editScope?.group === 'owner' ? editScope.title : undefined}
              lockedHeight={lockedHeight}
              isEditorBusy={isAnyEditorBusy}
              onCancelEdit={closeEditor}
              renderInlineEditor={renderEditor}
              onEdit={canEditOwner ? (title, keys, height) => openEditor({
                title, group: 'owner', fields: keys.map((key) => 'owner.' + key),
              }, height) : undefined}
            />

            {d.matches.length > 0 && (
              <div className="mt-4 flex flex-col gap-3">
                {d.matches.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[#B45309] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Possible existing owner</span>
                      </p>
                      <p className="text-[13px] text-[#0F172A] mt-0.5 truncate">
                        {m.full_name} · {m.mobile} · {m.email}
                      </p>
                    </div>
                    <AdminButton
                      variant="secondary"
                      size="sm"
                      icon={<Link2 className="w-3.5 h-3.5" />}
                      onClick={() => {
                        if (confirm('Link this request to ' + m.full_name + '?')) {
                          save('link', { owner: m.id });
                        }
                      }}
                    >
                      Link owner
                    </AdminButton>
                  </div>
                ))}
              </div>
            )}
          </AdminRecordPanel>

          <AdminRecordPanel id="photos">
            <AdminCard
              cardRef={photosCardRef}
              style={isPhotosEditing && lockedHeight ? { height: lockedHeight } : undefined}
              className={isPhotosEditing ? 'flex flex-col' : ''}
              bodyClassName={isPhotosEditing ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain admin-dropdown-scroll' : ''}
              title="Vehicle photos"
              subtitle={l.status === 'published'
                ? 'New photos are private until you review and republish the listing.'
                : 'Check photos for personal information and select the ones to publish.'}
              icon={<ImageIcon className="w-4 h-4" />}
              actions={
                <>
                {canEditSpecs && (
                  isPhotosEditing ? (
                    <AdminButton
                      variant="ghost"
                      size="sm"
                      aria-label="Close photo editor"
                      disabled={isAnyEditorBusy}
                      icon={<X className="h-4 w-4" />}
                      onClick={closeEditor}
                    />
                  ) : (
                    <AdminButton
                      variant="outline"
                      size="sm"
                      icon={<Plus className="h-4 w-4" />}
                      disabled={isAnyEditorBusy}
                      onClick={() => {
                        const height = photosCardRef.current?.getBoundingClientRect().height;
                        openEditor({ title: 'Manage photos', group: 'photos' }, height ? Math.round(height) : undefined);
                      }}
                    >
                      Add photos
                    </AdminButton>
                  )
                )}
                {l.review_required && !isPhotosEditing && (
                  <AdminButton
                    variant="outline"
                    size="sm"
                    icon={<ShieldCheck className="w-4 h-4" />}
                    onClick={() => save('recheck')}
                  >
                    Confirm ownership, category and documents rechecked
                  </AdminButton>
                )}
                </>
              }
            >
              {isPhotosEditing ? renderEditor() : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {photoFiles.map((f, i) => {
                    const isApproved = photos.includes(f.id);
                    return (
                      <div
                        key={f.id}
                        className={`rounded-[10px] border p-3 transition-colors ${
                          isApproved
                            ? 'border-[#BFDBFE] bg-[#EFF6FF]/40'
                            : 'border-[#E2E8F0] bg-[#F8FAFC]'
                        }`}
                      >
                        <a
                          href={'/api/admin/photos/' + f.id}
                          target="_blank"
                          rel="noreferrer"
                          className="block group relative overflow-hidden rounded-[8px] border border-[#E2E8F0] mb-2.5"
                        >
                          <img
                            className="w-full aspect-video object-cover bg-white group-hover:scale-[1.02] transition-transform duration-200"
                            src={'/api/admin/photos/' + f.id}
                            alt={f.display_name}
                          />
                          {f.cover && (
                            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F172A]/85 text-white text-[11px] font-medium">
                              <Sparkles className="w-3 h-3" aria-hidden="true" />
                              Cover
                            </span>
                          )}
                        </a>

                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#0F172A] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isApproved}
                              disabled={l.status === 'published' || closedListing}
                              onChange={(e) => setPhotoEdit({
                                savedAt,
                                photos: e.target.checked ? [...photos, f.id] : photos.filter((id) => id !== f.id),
                              })}
                              className="h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#3B82F6]/25"
                            />
                            <span>Approve photo {f.cover ? '· Cover' : ''}</span>
                          </label>

                          {!closedListing && (
                            <div className="inline-flex items-center gap-1">
                              {i > 0 && (
                                <AdminButton
                                  variant="secondary"
                                  size="xs"
                                  aria-label="Move photo up"
                                  onClick={() => reorderPhoto(i, i - 1)}
                                  icon={<ArrowUp className="w-3.5 h-3.5" />}
                                />
                              )}
                              {i < photoFiles.length - 1 && (
                                <AdminButton
                                  variant="secondary"
                                  size="xs"
                                  aria-label="Move photo down"
                                  onClick={() => reorderPhoto(i, i + 1)}
                                  icon={<ArrowDown className="w-3.5 h-3.5" />}
                                />
                              )}
                              {!f.cover && (
                                <AdminButton
                                  variant="outline"
                                  size="xs"
                                  onClick={() =>
                                    save('photo_order', {
                                      order: [
                                        f.id,
                                        ...photoFiles.filter((x) => x.id !== f.id).map((x) => x.id),
                                      ],
                                    })
                                  }
                                >
                                  Move to cover
                                </AdminButton>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </AdminCard>
          </AdminRecordPanel>

          <AdminRecordPanel id="documents">
            <AdminCard
              cardRef={docsCardRef}
              style={isDocsEditing && lockedHeight ? { height: lockedHeight } : undefined}
              className={isDocsEditing ? 'flex flex-col' : ''}
              bodyClassName={isDocsEditing ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain admin-dropdown-scroll' : ''}
              title="Verification documents"
              subtitle="Private links expire after five minutes. Each view is recorded."
              icon={<ShieldCheck className="w-4 h-4" />}
              actions={canEditSpecs && (
                isDocsEditing ? (
                  <AdminButton
                    variant="ghost"
                    size="sm"
                    aria-label="Close verification documents editor"
                    disabled={isAnyEditorBusy}
                    onClick={closeEditor}
                    icon={<X className="h-3.5 w-3.5" />}
                  />
                ) : (
                  <AdminButton
                    variant="outline"
                    size="sm"
                    aria-label="Edit verification documents"
                    disabled={isAnyEditorBusy}
                    onClick={() => {
                      const height = docsCardRef.current?.getBoundingClientRect().height;
                      openEditor({ title: 'Manage documents', group: 'documents' }, height ? Math.round(height) : undefined);
                    }}
                    icon={<Pencil className="h-3.5 w-3.5" />}
                  />
                )
              )}
            >
              {isDocsEditing ? renderEditor() : (
                <>
                  {documents.length === 0 ? (
                    <p className="text-[13px] text-[#64748B]">No verification documents uploaded.</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {documents.map((f) => {
                        const isExpired = Boolean(f.expiry && new Date(f.expiry) < new Date());
                        return (
                          <div
                            key={f.id}
                            className="flex items-center justify-between gap-3 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <button type="button" data-clean="" onClick={() => openDocument(f.id)}
                                className="block max-w-full truncate text-left text-[13px] font-semibold text-blue-700 hover:underline">
                                {caption(f.document_type)} · {f.display_name}
                              </button>
                              {(f.expiry || isExpired) && (
                                <p className="text-[11.5px] text-[#64748B] mt-0.5 flex items-center gap-2">
                                  {f.expiry && <span className="tabular-nums">Expires {f.expiry.slice(0, 10)}</span>}
                                  {isExpired && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] font-semibold">
                                      Expired
                                    </span>
                                  )}
                                </p>
                              )}
                            </div>
                            <AdminButton
                              variant="outline"
                              size="xs"
                              iconRight={<ExternalLink className="w-3.5 h-3.5" />}
                              onClick={() => openDocument(f.id)}
                            >
                              View
                            </AdminButton>
                          </div>
                        );
                      })}
                    </div>
                  )}

                </>
              )}
            </AdminCard>
          </AdminRecordPanel>

          <AdminRecordPanel id="pricing">
            {tab === 'pricing' && <RequestPricingCard key={`pricing-${l.revision}`} detail={d} save={save} onUpdated={onUpdated} />}
          </AdminRecordPanel>

          <AdminRecordPanel id="activity">
            <div className="grid lg:grid-cols-2 gap-5">
              <AdminCard title="Internal notes" icon={<MessageSquarePlus className="w-4 h-4" />}>
                <div className="flex flex-col gap-3">
                  <textarea
                    aria-label="Internal note"
                    data-clean=""
                    rows={3}
                    value={note}
                    placeholder="Add an internal review note…"
                    onChange={(e) => setNote(e.target.value)}
                    className={ADMIN_TEXTAREA_CLASS}
                  />
                  <div>
                    <AdminButton
                      variant="primary"
                      size="sm"
                      disabled={!note.trim()}
                      icon={<MessageSquarePlus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        save('note', { note });
                        setNote('');
                      }}
                    >
                      Add note
                    </AdminButton>
                  </div>
                </div>

                {d.notes.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[#F1F5F9] flex flex-col gap-2.5">
                    {d.notes.map((n, i) => (
                      <div
                        key={i}
                        className="rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5"
                      >
                        <p className="text-[11.5px] font-semibold text-[#1D4ED8]">{n.admin_id}</p>
                        <p className="text-[13px] text-[#0F172A] mt-0.5 whitespace-pre-wrap">{n.note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </AdminCard>

              <AdminCard title="Full history" icon={<History className="w-4 h-4" />}>
                {d.history.length === 0 ? (
                  <p className="text-[13px] text-[#64748B]">No history entries recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {d.history.map((h, i) => (
                      <div key={i} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[13px] font-semibold text-[#0F172A]">
                            {human(h.action)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-[#64748B] tabular-nums">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            {new Date(h.time).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#64748B] mt-0.5">{h.admin_id || 'Owner'}</p>
                        {h.note && <p className="text-[13px] text-[#334155] mt-1">{h.note}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </AdminCard>
            </div>
          </AdminRecordPanel>

          <AdminRecordPanel id="preview">
            {showPreview && (
              <AdminCard
                ariaLabel="Public listing preview"
                title="Public listing preview"
                icon={<Eye className="w-4 h-4" />}
                padding="none"
              >
                {previewError ? <p role="alert" className="p-4 text-sm text-rose-700">{previewError}</p>
                  : preview ? <VehicleDetailsContent preview vehicle={adaptRental({
                  ...preview,
                  photos: preview.photos.filter((photo) => l.status === 'published' ||
                    (!photoEdit && !d.publicationDraft && !photos.length) || photos.includes(photo.id)).map((photo) => photo.url),
                }, 0, (url) => url)} vehicles={[]} /> : <p className="p-4 text-sm" role="status">Loading preview…</p>}
              </AdminCard>
            )}
          </AdminRecordPanel>
        </AdminRecordTabs>
      </AdminCard>

      {showPublishModal && (
        <PublishReviewModal
          detail={d}
          photos={photos}
          busy={busy}
          error={error}
          save={save}
          onUpdated={onUpdated}
          onClose={() => setShowPublishModal(false)}
        />
      )}
    </div>
  );
}
