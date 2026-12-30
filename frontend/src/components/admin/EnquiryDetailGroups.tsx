import { useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Truck,
  User,
  UserRoundCheck,
} from 'lucide-react';
import { choices as enquiryChoices, enquiryStates } from '../../../../shared/enquiries';
import { human } from '../../services/admin';
import type { Item, ResponseData } from '../../services/operations';
import { AdminDatePicker } from './AdminDatePicker';
import { AdminSelect } from './AdminSelect';
import { EnquiryAvailability } from './EnquiryAvailability';
import { EMPTY_FACT } from './adminFacts';
import { formatShortDate } from './adminUi';
import { AdminButton } from './ui/AdminButton';
import { AdminFactList } from './ui/AdminFactList';
import { AdminRecordPanel, AdminRecordTabs } from './ui/AdminRecordTabs';
import { InlineFactCard } from './ui/InlineFactCard';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS, ADMIN_TEXTAREA_CLASS } from './ui/tokens';

type SaveFn = (body: Record<string, unknown>) => Promise<void>;

const EDITABLE_ENQUIRY_STATUSES = enquiryStates.filter((s) =>
  ['new', 'contacted', 'awaiting_owner_response', 'availability_confirmed', 'cancelled', 'closed'].includes(s),
);

function str(v: unknown): string {
  return v == null ? '' : String(v);
}

function buildCityOptions(choices: ResponseData['choices'] | undefined, currentCity: string, includeOther: boolean) {
  const map = new Map<string, string>();
  for (const opt of choices?.city || []) map.set(opt.id, opt.label);
  if (currentCity && !map.has(currentCity)) map.set(currentCity, currentCity);
  if (includeOther && !map.has('Other / not listed')) map.set('Other / not listed', 'Other / not listed');
  return Array.from(map, ([id, label]) => ({ id, label }));
}

function buildListingOptions(
  choices: ResponseData['choices'] | undefined,
  currentId: string,
  currentTitle: string,
  currentCity: string,
) {
  const map = new Map<string, string>();
  for (const opt of choices?.listing_id || []) map.set(opt.id, opt.label);
  if (currentId && !map.has(currentId)) {
    const label = [currentTitle || currentId, currentCity].filter(Boolean).join(' · ');
    map.set(currentId, label);
  }
  return Array.from(map, ([id, label]) => ({ id, label }));
}

export function EnquiryDetailGroups({
  row,
  choices,
  onSave,
  history,
  canViewCalendar,
  vehicleLink,
  activityActions,
}: {
  row: Item;
  choices?: ResponseData['choices'];
  onSave?: SaveFn;
  history?: ReactNode;
  canViewCalendar: boolean;
  vehicleLink?: ReactNode;
  activityActions?: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState('details');
  const [editingTitle, setEditingTitle] = useState<string | null>(null);
  const [lockedHeight, setLockedHeight] = useState<number>();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const keyRef = useRef<{ payload: string; key: string } | null>(null);

  const source = str(row.source);
  const listingId = str(row.listing_id || row.listing);
  const isConverted = str(row.status) === 'converted';

  const closeEditor = () => {
    setEditingTitle(null);
    setLockedHeight(undefined);
    setError('');
  };

  const startEdit = (title: string, height: number | undefined) => {
    setError('');
    setLockedHeight(height);
    if (title === 'Customer') {
      setDraft({
        name: str(row.name),
        phone: str(row.phone),
        email: str(row.email),
      });
    } else if (title === 'Rental request') {
      setDraft({
        listing_id: str(row.listing_id || row.listing),
        city: str(row.city),
        start: str(row.start),
        end: str(row.end),
        period: str(row.period || 'daily'),
        eventType: str(row.eventType),
        guests: str(row.guests),
        fleet: str(row.fleet),
        budget: str(row.budget),
      });
    } else if (title === 'Enquiry activity') {
      setDraft({
        status: str(row.status || 'new'),
        assigned: str(row.assigned),
        follow_up: str(row.follow_up),
      });
    } else if (title === 'Message and requirements') {
      setDraft({
        topic: str(row.topic),
        message: str(row.message),
        requirements: str(row.requirements),
      });
    }
    setEditingTitle(title);
  };

  async function submitSection(title: string) {
    if (!onSave || saving) return;
    setError('');

    let body: Record<string, unknown>;
    if (title === 'Enquiry activity') {
      body = {
        id: row.id,
        revision: row.revision,
        status: draft.status,
        assigned: draft.assigned,
        follow_up: draft.follow_up,
        reason: 'Updated Enquiry activity',
      };
    } else {
      const details: Record<string, string> = {};
      if (title === 'Customer') {
        details.name = draft.name ?? '';
        details.phone = draft.phone ?? '';
        details.email = draft.email ?? '';
      } else if (title === 'Rental request') {
        if (source === 'vehicle') {
          details.listing_id = draft.listing_id ?? '';
          details.period = draft.period ?? 'daily';
          details.start = draft.start ?? '';
          details.end = draft.end ?? '';
        } else if (source === 'event') {
          details.city = draft.city ?? '';
          details.period = draft.period ?? 'event';
          details.start = draft.start ?? '';
          details.end = draft.end ?? '';
          if (draft.eventType) details.eventType = draft.eventType;
          if (draft.guests) details.guests = draft.guests;
          if (draft.fleet) details.fleet = draft.fleet;
          details.budget = draft.budget ?? '';
        } else {
          details.city = draft.city ?? '';
        }
      } else if (title === 'Message and requirements') {
        if (source === 'contact' || row.topic != null) details.topic = draft.topic ?? '';
        details.message = draft.message ?? '';
        if (row.requirements != null && row.requirements !== '') details.requirements = draft.requirements ?? '';
      }
      body = {
        action: 'edit_details',
        id: row.id,
        revision: row.revision,
        details,
        reason: `Updated ${title}`,
      };
    }

    const serialized = JSON.stringify(body);
    const key = keyRef.current?.payload === serialized ? keyRef.current.key : crypto.randomUUID();
    keyRef.current = { payload: serialized, key };

    setSaving(true);
    try {
      await onSave({ ...body, key });
      keyRef.current = null;
      closeEditor();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function renderEditor(title: string) {
    const update = (k: string, v: string) => setDraft((prev) => ({ ...prev, [k]: v }));

    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submitSection(title);
        }}
      >
        {title === 'Customer' && (
          <>
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Name</span>
              <input
                required
                data-clean=""
                value={draft.name ?? ''}
                onChange={(e) => update('name', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </label>
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Phone</span>
              <input
                required
                data-clean=""
                value={draft.phone ?? ''}
                onChange={(e) => update('phone', e.target.value)}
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
          </>
        )}

        {title === 'Rental request' && (
          <>
            {source === 'vehicle' ? (
              <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                <span>Vehicle</span>
                <AdminSelect
                  ariaLabel="Vehicle"
                  value={draft.listing_id ?? ''}
                  placeholder="Select vehicle"
                  onChange={(val) => update('listing_id', val)}
                  options={buildListingOptions(
                    choices,
                    str(row.listing_id || row.listing),
                    str(row.listing_title),
                    str(row.city),
                  )}
                />
              </div>
            ) : (
              <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                <span>Location</span>
                <AdminSelect
                  ariaLabel="Location"
                  value={draft.city ?? ''}
                  placeholder="Select city"
                  onChange={(val) => update('city', val)}
                  options={buildCityOptions(choices, str(row.city), source === 'contact')}
                />
              </div>
            )}

            {source !== 'contact' && (
              <>
                <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>Start date</span>
                  <AdminDatePicker
                    ariaLabel="Start date"
                    value={draft.start ?? ''}
                    allowClear={false}
                    onChange={(val) => update('start', val)}
                  />
                </div>
                <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>End date</span>
                  <AdminDatePicker
                    ariaLabel="End date"
                    value={draft.end ?? ''}
                    minDate={draft.start || undefined}
                    allowClear={false}
                    onChange={(val) => update('end', val)}
                  />
                </div>
                <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>Rental period</span>
                  <AdminSelect
                    ariaLabel="Rental period"
                    value={draft.period ?? ''}
                    onChange={(val) => update('period', val)}
                    options={enquiryChoices.period.map((p) => ({ id: p, label: human(p) }))}
                  />
                </div>
              </>
            )}

            {source === 'event' && (
              <>
                <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>Event type</span>
                  <AdminSelect
                    ariaLabel="Event type"
                    value={draft.eventType ?? ''}
                    placeholder="Select event type"
                    onChange={(val) => update('eventType', val)}
                    options={enquiryChoices.eventType.map((v) => ({ id: v, label: v }))}
                  />
                </div>
                <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>Guests</span>
                  <AdminSelect
                    ariaLabel="Guests"
                    value={draft.guests ?? ''}
                    placeholder="Select guests"
                    onChange={(val) => update('guests', val)}
                    options={enquiryChoices.guests.map((v) => ({ id: v, label: v }))}
                  />
                </div>
                <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>Requested fleet</span>
                  <AdminSelect
                    ariaLabel="Requested fleet"
                    value={draft.fleet ?? ''}
                    placeholder="Select fleet"
                    onChange={(val) => update('fleet', val)}
                    options={enquiryChoices.fleet.map((v) => ({ id: v, label: v }))}
                  />
                </div>
                <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                  <span>Budget</span>
                  <input
                    data-clean=""
                    value={draft.budget ?? ''}
                    onChange={(e) => update('budget', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </label>
              </>
            )}
          </>
        )}

        {title === 'Enquiry activity' && (
          <>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Status</span>
              <AdminSelect
                ariaLabel="Status"
                value={draft.status ?? 'new'}
                onChange={(val) => update('status', val)}
                options={EDITABLE_ENQUIRY_STATUSES.map((s) => ({ id: s, label: human(s) }))}
              />
            </div>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Assigned to</span>
              <AdminSelect
                ariaLabel="Assigned to"
                value={draft.assigned ?? ''}
                placeholder="Unassigned"
                onChange={(val) => update('assigned', val)}
                options={[{ id: '', label: 'Unassigned' }, ...(choices?.assigned || [])]}
              />
            </div>
            <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Follow-up date</span>
              <AdminDatePicker
                ariaLabel="Follow-up date"
                value={draft.follow_up ?? ''}
                onChange={(val) => update('follow_up', val)}
              />
            </div>
          </>
        )}

        {title === 'Message and requirements' && (
          <>
            {(source === 'contact' || row.topic != null) && (
              <div className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                <span>Topic</span>
                <AdminSelect
                  ariaLabel="Topic"
                  value={draft.topic ?? ''}
                  placeholder="Select topic"
                  onChange={(val) => update('topic', val)}
                  options={enquiryChoices.topic.map((v) => ({ id: v, label: v }))}
                />
              </div>
            )}
            <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
              <span>Message</span>
              <textarea
                data-clean=""
                rows={3}
                required={source === 'contact'}
                value={draft.message ?? ''}
                onChange={(e) => update('message', e.target.value)}
                className={`resize-none overflow-y-auto ${ADMIN_TEXTAREA_CLASS}`}
              />
            </label>
            {row.requirements != null && row.requirements !== '' && (
              <label className={`flex flex-col gap-1 ${ADMIN_LABEL_CLASS}`}>
                <span>Requirements</span>
                <textarea
                  data-clean=""
                  rows={2}
                  value={draft.requirements ?? ''}
                  onChange={(e) => update('requirements', e.target.value)}
                  className={`resize-none overflow-y-auto ${ADMIN_TEXTAREA_CLASS}`}
                />
              </label>
            )}
          </>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-[12.5px] font-medium text-[#BE123C] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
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

  const groups = [
    {
      title: 'Customer',
      tab: 'details',
      icon: User,
      editable: Boolean(onSave),
      fields: [['Name', row.name], ['Phone', row.phone], ['Email', row.email]],
    },
    {
      title: 'Rental request',
      tab: 'details',
      icon: CalendarDays,
      editable: Boolean(onSave) && !isConverted,
      fields: [
        ...(source === 'vehicle' || row.listing_title ? [['Vehicle', row.listing_title]] : []),
        ['Location', row.city],
        ...(source === 'contact' ? [] : [
          ['Start date', row.start && formatShortDate(row.start)],
          ['End date', row.end && formatShortDate(row.end)],
          ['Rental period', row.period && human(String(row.period))],
          ...(row.duration ? [['Duration', row.duration]] : []),
        ]),
        ...(source === 'event' ? [
          ['Event type', row.eventType],
          ['Guests', row.guests],
          ['Requested fleet', row.fleet],
          ['Budget', row.budget],
        ] : []),
      ],
    },
    {
      title: 'Vehicle owner',
      tab: 'owner',
      icon: Truck,
      editable: false,
      fields: [
        ['Name', row.owner_name],
        ['Phone', row.owner_mobile],
        ['WhatsApp', row.owner_whatsapp],
        ['Email', row.owner_email],
      ],
    },
    {
      title: 'Enquiry activity',
      tab: 'activity',
      icon: UserRoundCheck,
      editable: Boolean(onSave) && !isConverted,
      fields: [
        ['Status', row.status && human(String(row.status))],
        ['Source', row.source && human(String(row.source))],
        ['Submitted', row.created_at && formatShortDate(row.created_at)],
        ['Contact consent', typeof row.consent === 'boolean' ? (row.consent ? 'Yes' : 'No') : row.consent && human(String(row.consent))],
        ['Assigned to', choices?.assigned?.find(({ id }) => id === row.assigned)?.label || row.assigned || 'Unassigned'],
        ['Follow-up date', row.follow_up && formatShortDate(row.follow_up)],
      ],
    },
    {
      title: 'Message and requirements',
      tab: 'message',
      icon: ClipboardList,
      editable: Boolean(onSave),
      fields: [
        ...(source === 'contact' || row.topic != null ? [['Topic', row.topic]] : []),
        ['Message', row.message],
        ...(row.requirements ? [['Requirements', row.requirements]] : []),
      ],
    },
  ];

  const visibleGroups = groups.filter(({ tab, fields }) =>
    tab !== 'owner' || fields.some(([, value]) => str(value).trim()),
  ).map((group) => ({
    ...group,
    fields: group.fields.map(([label, value]) => ({ label: String(label), value: str(value).trim() ? String(value) : EMPTY_FACT })),
  }));
  const tabs = [
    { id: 'details', label: 'Details' },
    { id: 'vehicle', label: 'Vehicle' },
    { id: 'owner', label: 'Vehicle owner' },
    ...(canViewCalendar ? [{ id: 'calendar', label: 'Availability calendar' }] : []),
    { id: 'message', label: 'Message' },
    { id: 'activity', label: 'Activity' },
  ].filter(({ id }) => id === 'vehicle' || id === 'calendar' || visibleGroups.some(({ tab }) => tab === id));

  return (
    <AdminRecordTabs label="Enquiry sections" tabs={tabs} disabled={saving} onChange={(id) => {
      closeEditor();
      setActiveTab(id);
    }}>
      {tabs.map(({ id }) => (
        <AdminRecordPanel key={id} id={id}>
          <div className={id === 'details' ? 'grid items-start gap-4 md:grid-cols-2' : 'space-y-4'}>
            {visibleGroups.filter(({ tab }) => tab === id).map(({ title, icon: Icon, fields, editable }) => (
              <InlineFactCard
                key={title}
                title={title}
                icon={<Icon className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />}
                isEditing={editingTitle === title}
                lockedHeight={lockedHeight}
                canEdit={editable}
                inset
                disabled={saving}
                onEdit={(height) => startEdit(title, height)}
                onCancel={closeEditor}
                editor={renderEditor(title)}
              >
                <AdminFactList fields={fields} columns={id === 'details'} />
              </InlineFactCard>
            ))}
            {id === 'vehicle' && (
              listingId ? (
                <section aria-label="Linked vehicle" className="rounded-lg border border-slate-200 px-4 py-3">
                  <h3 className="text-sm font-semibold text-slate-900">{str(row.listing_title) || 'Linked vehicle'}</h3>
                  {row.city ? <p className="mt-1 text-sm text-slate-600">{str(row.city)}</p> : null}
                  {vehicleLink && <div className="mt-3">{vehicleLink}</div>}
                </section>
              ) : <p className="text-sm text-slate-600">No vehicle is linked to this enquiry.</p>
            )}
            {id === 'calendar' && (
              listingId ? (
                activeTab === 'calendar' && <EnquiryAvailability
                  key={listingId + ':' + str(row.start)}
                  listingId={listingId}
                  requestedDate={str(row.start)}
                />
              ) : <p className="text-sm text-slate-600">Link a vehicle to check its availability.</p>
            )}
            {id === 'activity' && (
              <>
                {activityActions}
                {history || <p className="text-sm text-slate-600">No activity recorded.</p>}
              </>
            )}
          </div>
        </AdminRecordPanel>
      ))}
    </AdminRecordTabs>
  );
}
