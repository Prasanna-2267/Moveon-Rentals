import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Truck } from 'lucide-react';
import { admin, type Detail } from '../services/admin';
import { useDirectory } from '../services/directory';
import { type Correction } from '../services/listingService';
import { AdminButton } from './admin/ui/AdminButton';
import { AdminCard } from './admin/ui/AdminCard';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS } from './admin/ui/tokens';
import { Fields } from './listing/Fields';
import { Uploads } from './listing/Uploads';
import { metadata, useAttachments, type Attachment } from './listing/attachments';
import { answersWithDefaults, normalize, prefill, sections } from './listing/model';
import { registrationConditions, registrationPhotoLimits } from '../../../shared/listingValidation';

export type VehicleEditScope =
  | { title: string; group: 'vehicle' | 'owner'; fields: string[]; rates?: boolean }
  | { title: string; group: 'photos' | 'documents' };

type EditorProps = {
  id: string;
  done: (updated: Detail) => void;
  cancel?: () => void;
  scope?: VehicleEditScope;
  onBusyChange?: (busy: boolean) => void;
  inline?: boolean;
};
type EditorData = Correction & { ownerRevision: number };

export function VehicleEditor({ id, done, cancel, scope, onBusyChange, inline = false }: EditorProps) {
  const [data, setData] = useState<EditorData>();
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    admin<EditorData>('specifications/' + id)
      .then((r) => {
        if (live) setData(r);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [id]);

  if (data) {
    return (
      <Editor
        id={id}
        data={data}
        done={done}
        cancel={cancel}
        scope={scope}
        onBusyChange={onBusyChange}
        inline={inline}
      />
    );
  }

  if (error) {
    const content = (
      <div className="flex flex-col gap-3">
        <div
          role="alert"
          className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
        {cancel && (
          <div>
            <AdminButton size={inline ? 'sm' : 'md'} onClick={cancel}>
              Cancel
            </AdminButton>
          </div>
        )}
      </div>
    );
    return inline ? content : <AdminCard padding="md">{content}</AdminCard>;
  }

  const loading = (
    <div role="status" className="flex items-center gap-2.5 text-[13.5px] text-[#64748B]">
      <Loader2 className="w-4 h-4 text-[#1D4ED8] animate-spin shrink-0" aria-hidden="true" />
      <span>Loading vehicle…</span>
    </div>
  );
  return inline ? loading : <AdminCard padding="md">{loading}</AdminCard>;
}

function Editor({ id, data, done, cancel, scope, onBusyChange, inline = false }: EditorProps & { data: EditorData }) {
  const dir = useDirectory();
  const [raw, setRaw] = useState(() => prefill(data));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const items: Attachment[] = [];
  for (const kind of ['photos', 'documents'] as const) {
    for (const file of data[kind]) {
      items.push({
        kind,
        id: file.uploadId,
        uploadId: file.uploadId,
        existing: true,
        file,
        url: kind === 'photos' ? '/api/admin/photos/' + file.uploadId : '',
        cover: file.cover,
        percent: 100,
        document_type: file.document_type || '',
        expiry: file.expiry || '',
      });
    }
  }

  const maxBytes = dir ? dir.fileMB * 1048576 : undefined;
  const files = useAttachments(items, maxBytes);
  const photoLimits = data.submissionVersion === 2 ? registrationPhotoLimits(dir?.minPhotos, dir?.maxPhotos) : undefined;
  const answers = answersWithDefaults(raw);
  const simplified = data.submissionVersion === 2;
  const pages = sections(
    answers,
    [
      ...new Set([
        String(data.vehicle.city),
        String(data.owner.city || data.vehicle.city),
        ...(dir?.cities || []).filter((c) => c.active).map((c) => c.name),
      ]),
    ],
    dir && [...new Set([String(data.vehicle.category), ...dir.options.filter((o) => o.group === 'category').map((o) => o.name)])],
    dir && [...new Set([...(Array.isArray(data.vehicle.equipment) ? data.vehicle.equipment : []),
      ...dir.options.filter((o) => o.group !== 'category' && o.visible !== 'no').map((o) => o.name)])],
    [...new Set([data.owner.state, ...(dir?.cities || []).map((city) => city.state)])],
  );
  const fields = scope && 'fields' in scope
    ? pages.flat().map((section) => ({
      ...section,
      fields: section.fields.filter((field) => scope.fields.includes(field.path) || (
        scope.rates && field.path.startsWith('rates.') &&
        (!simplified || answers['vehicle.preferred_periods']?.includes(field.path.split('.')[1]))
      )).map((field) => {
        if (simplified && field.path === 'vehicle.condition') return { ...field, options: registrationConditions };
        if (simplified && (field.path.startsWith('rates.') || field.path === 'vehicle.manufacture_year'))
          return { ...field, optional: false };
        return field;
      }),
    })).filter((section) => section.fields.length)
    : scope ? [] : pages.slice(1, 4).flat();
  const media = scope?.group === 'photos' || scope?.group === 'documents' ? [scope.group] : undefined;

  const form = (
    <div className={inline ? 'lv lv-inline-card' : undefined}>
      <form
        className={inline ? 'flex flex-col gap-3.5' : 'lv flex flex-col gap-5'}
        onSubmit={async (e) => {
          e.preventDefault();
          const reason = inline
            ? scope
              ? `Edited ${scope.title}`
              : 'Updated vehicle details'
            : new FormData(e.currentTarget).get('reason');
          setBusy(true);
          onBusyChange?.(true);
          setError('');
          try {
            const normalized = normalize(
              fields.flatMap((section) => section.fields),
              answers,
              simplified && Boolean(scope),
            );
            const list = (kind: string) => files.items.filter((f) => f.kind === kind).map(metadata);
            const updated = scope && 'fields' in scope
              ? { ...data[scope.group], ...Object.fromEntries(scope.fields.map((path) => {
                const key = path.split('.')[1];
                return [key, normalized[scope.group][key]];
              })) }
              : undefined;
            const payload = scope
              ? 'fields' in scope
                ? { [scope.group]: updated, ...(scope.rates ? { rates: normalized.rates } : {}) }
                : { [scope.group]: list(scope.group) }
              : { vehicle: normalized.vehicle, rates: normalized.rates, photos: list('photos'), documents: list('documents') };
            const updatedDetail = await admin<Detail>('requests/' + id, {
              action: scope?.group === 'owner' ? 'edit_owner' : 'specifications',
              reason,
              revision: data.revision,
              ownerRevision: data.ownerRevision,
              ...((media || !scope) ? { session: await files.session() } : {}),
              data: payload,
            });
            done(updatedDetail);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
            onBusyChange?.(false);
          }
        }}
      >
        <Fields
          sections={fields}
          answers={answers}
          set={(key, v) => setRaw({ ...raw, [key]: v })}
          errors={{}}
        />
        {(media || !scope) && <Uploads
          files={files}
          kinds={media}
          minPhotos={photoLimits?.min ?? dir?.minPhotos}
          maxPhotos={photoLimits?.max ?? dir?.maxPhotos}
          maxMB={dir?.fileMB}
          identityDocuments={data.submissionVersion === 2}
          showDocumentExpiry
          errors={{}}
          attempted={false}
        />}

        {!inline && (
          <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
            <span>Reason</span>
            <input
              name="reason"
              data-clean=""
              required
              placeholder="Reason for specification or attachment update"
              className={ADMIN_INPUT_CLASS}
            />
          </label>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center gap-2 pt-2 border-t border-[#F1F5F9]">
          <AdminButton
            type="submit"
            variant="primary"
            size={inline ? 'sm' : 'md'}
            loading={busy}
            disabled={busy || files.items.some((f) => !f.uploadId)}
            icon={<CheckCircle2 className="w-4 h-4" />}
          >
            Save changes
          </AdminButton>
          {cancel && (
            <AdminButton variant="secondary" size={inline ? 'sm' : 'md'} disabled={busy} onClick={cancel}>
              Cancel
            </AdminButton>
          )}
        </div>
      </form>
    </div>
  );

  if (inline) return form;

  return (
    <AdminCard
      title={scope?.title || 'Edit vehicle'}
      icon={<Truck className="w-4 h-4" />}
    >
      {form}
    </AdminCard>
  );
}
