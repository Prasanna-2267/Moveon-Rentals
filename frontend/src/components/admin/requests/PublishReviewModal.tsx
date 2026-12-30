import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  IndianRupee,
  Ruler,
  Sparkles,
  Truck,
  UserCheck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { admin, human, money, type Detail } from '../../../services/admin';
import { ownerFactGroups, readAdminFacts } from '../adminFacts';
import { StatusBadge } from '../StatusBadge';
import { AdminButton } from '../ui/AdminButton';
import type { DetailField } from '../ui/AdminDetailGrid';
import { AdminFactList } from '../ui/AdminFactList';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS, ADMIN_TEXTAREA_CLASS } from '../ui/tokens';

type Save = (action: string, extra?: Record<string, unknown>) => Promise<boolean>;

interface EditableFields {
  title: string;
  summary: string;
  description: string;
  restrictions: string;
  availability_notes: string;
  special_conditions: string;
  additional_info: string;
  maintenance: string;
}

type ListingRecord = Record<string, unknown>;

function readText(record: ListingRecord, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value : '';
}

function initialEditableFields(listing: Detail['listing']): EditableFields {
  const record = listing as unknown as ListingRecord;
  return {
    title: listing.title ?? '',
    summary: listing.summary ?? '',
    description: listing.description ?? '',
    restrictions: readText(record, 'restrictions'),
    availability_notes: readText(record, 'availability_notes'),
    special_conditions: readText(record, 'special_conditions'),
    additional_info: readText(record, 'additional_info'),
    maintenance: readText(record, 'maintenance'),
  };
}

function ReviewSection({
  title,
  icon,
  fields,
  emptyText = 'No details recorded.',
}: {
  title: string;
  icon: ReactNode;
  fields: DetailField[];
  emptyText?: string;
}) {
  return (
    <section className="rounded-[12px] border border-[#E2E8F0] bg-white p-4">
      <h4 className="flex items-center gap-2 text-[13.5px] font-semibold text-[#0F172A] pb-2 border-b border-[#F1F5F9]">
        <span className="text-[#1D4ED8]" aria-hidden="true">
          {icon}
        </span>
        <span>{title}</span>
      </h4>
      {fields.length > 0 ? (
        <AdminFactList fields={fields} />
      ) : (
        <p className="mt-2.5 text-[13px] text-[#64748B]">{emptyText}</p>
      )}
    </section>
  );
}

export function PublishReviewModal({
  detail,
  photos,
  busy,
  error,
  save,
  onUpdated,
  onClose,
}: {
  detail: Detail;
  photos: string[];
  busy: boolean;
  error: string;
  save: Save;
  onUpdated: (detail: Detail) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listing = detail.listing;
  const listingRecord = listing as unknown as ListingRecord;
  const initial = initialEditableFields(listing);

  const [form, setForm] = useState<EditableFields>(initial);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [publishFailed, setPublishFailed] = useState(false);

  const isBusy = submitting || busy;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  const photoFiles = detail.files.filter((f) => f.kind === 'photo' && photos.includes(f.id));

  const hasEdits = (Object.keys(initial) as (keyof EditableFields)[]).some(
    (key) => form[key].trim() !== initial[key].trim(),
  );

  const unpricedRates = detail.rates.filter(
    (r) => r.needs_recheck || (!r.quote_required && r.customer_paise == null),
  );

  const ownerFields: DetailField[] = [
    ...readAdminFacts(detail.owner, ownerFactGroups['Contact and ownership'].split(' ')),
    ...readAdminFacts(detail.owner, ownerFactGroups.Address.split(' ')),
  ];

  const vehicleSpecFields = readAdminFacts(listingRecord, [
    'reference',
    'category',
    'style',
    'make_model',
    'manufacture_year',
    'condition',
    'ownership',
    'registration_applicable',
    'registration_number',
    'operational',
    'operational_explanation',
    'inspection',
    'inspection_locality',
    'defects',
  ]);

  const dimensionFields = readAdminFacts(listingRecord, [
    'length',
    'width',
    'height',
    'dimension_unit',
    'weight_kg',
    'interior_layout',
    'seating',
    'seating_description',
  ]);

  const equipmentFields = readAdminFacts(listingRecord, [
    'equipment',
    'equipment_other',
    'equipment_condition',
    'equipment_notes',
    'serving_windows',
    'exclusions',
    'excluded_appliances',
  ]);

  const powerWaterFields = readAdminFacts(listingRecord, [
    'electrical',
    'power_sources',
    'voltage',
    'generator_kva',
    'outlets',
    'electrical_notes',
    'fresh_tank',
    'fresh_litres',
    'waste_tank',
    'waste_litres',
    'external_water',
    'drainage',
    'water_notes',
  ]);

  const rentalTermsFields: DetailField[] = [
    ...readAdminFacts(listingRecord, [
      'preferred_periods',
      'availability',
      'available_from',
      'min_duration',
      'min_unit',
      'max_duration',
      'max_unit',
      'negotiable',
      'taxes',
      'delivery',
      'delivery_charge',
      'delivery_radius_km',
      'pickup',
      'pickup_address',
      'city',
      'pin',
      'other_charges',
      'event_use',
      'business_use',
    ]),
  ];

  async function handleConfirmPublish() {
    if (isBusy) return;
    setModalError('');
    setPublishFailed(false);

    if (!form.title.trim() || !form.summary.trim() || !form.description.trim()) {
      setModalError('Title, summary, and description are required before publishing.');
      return;
    }

    setSubmitting(true);
    try {
      let nextRevision: number | undefined;
      if (hasEdits) {
        const updated = await admin<Detail>('requests/' + listing.id, {
          action: 'edit',
          revision: listing.revision,
          title: form.title.trim(),
          summary: form.summary.trim(),
          description: form.description.trim(),
          restrictions: form.restrictions.trim() || null,
          availability_notes: form.availability_notes.trim() || null,
          special_conditions: form.special_conditions.trim() || null,
          additional_info: form.additional_info.trim() || null,
          maintenance: form.maintenance.trim() || null,
        });
        onUpdated(updated);
        nextRevision = updated.listing.revision;
      }

      const ok = await save(
        'published',
        nextRevision !== undefined ? { photos, revision: nextRevision } : { photos },
      );
      if (ok) {
        onClose();
      } else {
        setPublishFailed(true);
      }
    } catch (err) {
      setModalError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const displayedError = modalError || (publishFailed ? error : '');

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="publish-review-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!isBusy) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !isBusy) onClose();
      }}
      className="mvm-admin-clean fixed inset-0 m-auto w-[min(960px,calc(100vw-1.5rem))] max-h-[90vh] rounded-[14px] border border-[#E2E8F0] bg-white p-0 text-[#0F172A] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)] backdrop:bg-[#0F172A]/45 backdrop:backdrop-blur-sm overflow-hidden"
    >
      <div className="flex flex-col max-h-[90vh]">
        <header className="shrink-0 px-5 py-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-[10px] bg-[#EFF6FF] border border-[#DBEAFE] text-[#1D4ED8] inline-flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <CheckCircle2 className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id="publish-review-modal-title"
                  className="text-[16px] font-semibold text-[#0F172A] tracking-[-0.01em]"
                >
                  Review &amp; publish listing
                </h3>
                <StatusBadge status={listing.status} />
              </div>
              <p className="text-[12px] text-[#64748B] font-mono tabular-nums mt-0.5 truncate">
                {listing.reference} · {listing.city}
              </p>
            </div>
          </div>

          <AdminButton
            variant="ghost"
            size="sm"
            aria-label="Close publish review modal"
            disabled={isBusy}
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
          />
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#F8FAFC] p-5 space-y-5 admin-dropdown-scroll">
          <section className="rounded-[12px] border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9]">
              <h4 className="flex items-center gap-2 text-[13.5px] font-semibold text-[#0F172A]">
                <ImageIcon className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <span>Selected public photos</span>
              </h4>
              <span
                className={`text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full border tabular-nums ${
                  photoFiles.length > 0
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                    : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                }`}
              >
                {photoFiles.length} {photoFiles.length === 1 ? 'photo' : 'photos'} selected
              </span>
            </div>

            {photoFiles.length === 0 ? (
              <div
                role="status"
                className="mt-3 rounded-[8px] border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] text-[#B45309] flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  No public photos are selected. Select approved photos on the Vehicle photos card before publishing.
                </span>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {photoFiles.map((file) => (
                  <div
                    key={file.id}
                    className="relative overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC]"
                  >
                    <img
                      src={'/api/admin/photos/' + file.id}
                      alt={file.display_name}
                      className="w-full aspect-video object-cover"
                    />
                    {file.cover && (
                      <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#0F172A]/85 text-white text-[10.5px] font-medium">
                        <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                        Cover
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[12px] border border-[#BFDBFE] bg-white p-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9]">
              <h4 className="flex items-center gap-2 text-[13.5px] font-semibold text-[#0F172A]">
                <FileText className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <span>Public listing copy &amp; extra details</span>
              </h4>
              <span className="text-[11.5px] text-[#64748B]">
                Edit or add notes before publishing
              </span>
            </div>

            <div className="mt-3.5 grid gap-3.5">
              <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                <span>Title *</span>
                <input
                  data-clean=""
                  required
                  disabled={isBusy}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className={ADMIN_INPUT_CLASS}
                />
              </label>

              <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                <span>Summary *</span>
                <textarea
                  data-clean=""
                  required
                  rows={2}
                  disabled={isBusy}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className={ADMIN_TEXTAREA_CLASS}
                />
              </label>

              <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                <span>Description *</span>
                <textarea
                  data-clean=""
                  required
                  rows={4}
                  disabled={isBusy}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className={ADMIN_TEXTAREA_CLASS}
                />
              </label>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                {(
                  [
                    ['restrictions', 'Restrictions', 'Usage, route, or menu restrictions'],
                    ['availability_notes', 'Availability notes', 'Scheduling or blackout notes'],
                    ['special_conditions', 'Special conditions', 'Handover or operating conditions'],
                    ['maintenance', 'Maintenance notes', 'Service schedule or condition notes'],
                  ] as const
                ).map(([key, label, placeholder]) => (
                  <label key={key} className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                    <span>{label}</span>
                    <textarea
                      data-clean=""
                      rows={2}
                      disabled={isBusy}
                      placeholder={placeholder}
                      value={form[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                      className={ADMIN_TEXTAREA_CLASS}
                    />
                  </label>
                ))}
              </div>

              <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                <span>Additional info</span>
                <textarea
                  data-clean=""
                  rows={2}
                  disabled={isBusy}
                  placeholder="Any extra context for operations or listing review"
                  value={form.additional_info}
                  onChange={(e) => setForm({ ...form, additional_info: e.target.value })}
                  className={ADMIN_TEXTAREA_CLASS}
                />
              </label>
            </div>
          </section>

          <section className="rounded-[12px] border border-[#E2E8F0] bg-white p-4">
            <h4 className="flex items-center gap-2 text-[13.5px] font-semibold text-[#0F172A] pb-2 border-b border-[#F1F5F9]">
              <IndianRupee className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <span>Pricing, rates &amp; rental terms</span>
            </h4>

            {unpricedRates.length > 0 && (
              <div
                role="status"
                className="mt-3 rounded-[8px] border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] text-[#B45309] flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {unpricedRates.length} rate{unpricedRates.length === 1 ? '' : 's'} still need pricing review in the Pricing tab.
                </span>
              </div>
            )}

            {detail.rates.length > 0 && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {detail.rates.map((r) => (
                  <div
                    key={r.period}
                    className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                      {human(r.period)}
                    </p>
                    <p className="text-[14px] font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                      {r.quote_required ? 'Quote' : money(r.customer_paise)}
                    </p>
                    <p className="text-[11.5px] text-[#64748B] tabular-nums mt-0.5">
                      Owner: {money(r.owner_paise)}
                    </p>
                    {r.needs_recheck && (
                      <p className="text-[11px] font-medium text-[#B45309] mt-1">Recheck required</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {rentalTermsFields.length > 0 && <AdminFactList fields={rentalTermsFields} />}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <ReviewSection
              title="Owner contact & business info"
              icon={<UserCheck className="w-4 h-4" />}
              fields={ownerFields}
            />
            <ReviewSection
              title="Vehicle specifications"
              icon={<Truck className="w-4 h-4" />}
              fields={vehicleSpecFields}
            />
            <ReviewSection
              title="Dimensions & layout"
              icon={<Ruler className="w-4 h-4" />}
              fields={dimensionFields}
            />
            <ReviewSection
              title="Equipment & safety"
              icon={<Wrench className="w-4 h-4" />}
              fields={equipmentFields}
            />
          </div>

          <ReviewSection
            title="Power & water"
            icon={<Zap className="w-4 h-4" />}
            fields={powerWaterFields}
          />
        </div>

        <footer className="shrink-0 px-5 py-3.5 border-t border-[#E2E8F0] bg-white flex flex-col gap-3">
          {displayedError && (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{displayedError}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[12px] text-[#64748B]">
              {hasEdits
                ? 'Modified details will be saved before publishing.'
                : 'Confirm all vehicle details, pricing, and photos are ready to go live.'}
            </p>
            <div className="flex items-center gap-2 ml-auto">
              <AdminButton
                variant="secondary"
                size="md"
                disabled={isBusy}
                onClick={onClose}
              >
                Cancel
              </AdminButton>
              <AdminButton
                variant="primary"
                size="md"
                loading={isBusy}
                disabled={isBusy}
                icon={<CheckCircle2 className="w-4 h-4" />}
                onClick={() => void handleConfirmPublish()}
              >
                Confirm &amp; Publish
              </AdminButton>
            </div>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
