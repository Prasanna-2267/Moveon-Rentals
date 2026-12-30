import type { ReactNode } from 'react';
import {
  Activity,
  Bell,
  Building2,
  Check,
  ExternalLink,
  History,
  Layers,
  MapPin,
  Pencil,
  Percent,
  Phone,
  Plus,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { human } from '../../../services/admin';
import {
  NOTIFICATION_TYPES,
  hiddenAdminSections,
  fieldLabel,
  permissions as ALL_PERMISSIONS,
  show,
  type Filters,
  type Item,
  type ResponseData,
} from '../../../services/operations';
import { AdminPagination } from '../AdminPagination';
import { FilterToolbar } from '../FilterToolbar';
import { StatusBadge } from '../StatusBadge';
import { formatShortDate } from '../adminUi';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import { AdminDataTable, type AdminColumn } from '../ui/AdminDataTable';
import { AdminDetailGrid, type DetailField } from '../ui/AdminDetailGrid';
import { ADMIN_MONO_TAG_CLASS } from '../ui/tokens';
import { equipmentInfo } from '../../../services/equipment';
import { locationLandmark } from '../../../../../shared/citiesData';
import { CityLandmarkIcon } from '../../icons/CityLandmarkIcons';

export type ConfigurationSection = 'options' | 'locations' | 'staff' | 'settings' | 'activity';

export interface ConfigurationViewProps {
  section: ConfigurationSection;
  data: ResponseData;
  row?: Item;
  path: string;
  filters: Filters;
  filterKeys: string[];
  page: number;
  can: (permission: string) => boolean;
  onFilter: (next: Filters) => void;
  onSelect: (row: Item) => void;
  onOpenAction: (action: string) => void;
  onGo: (section: string, id?: string, filters?: Filters, action?: string) => void;
  optionPage: number;
  onOptionPageChange: (page: number) => void;
  visibilitySaving?: boolean;
  onToggleVisibility: (row: Item, enabled: boolean) => void;
}

const SETTINGS_CONTACT_KEYS = ['phone', 'whatsapp', 'email', 'address'] as const;
const SETTINGS_BOOKING_KEYS = [
  'monthDays',
  'advancePercent',
  'dueDays',
  'refundDays',
  'reminderDays',
  'holdMinutes',
  'signed',
  'paid',
  'minPhotos',
  'maxPhotos',
  'fileMB',
  'linkDays',
] as const;
const SETTINGS_COMMISSION_KEYS = [
  'dailyRule',
  'daily',
  'weeklyRule',
  'weekly',
  'monthlyRule',
  'monthly',
  'eventRule',
  'event',
] as const;
const SETTINGS_NOTIFY_KEYS = ['recipients', 'template'] as const;

const KNOWN_SETTINGS_KEYS = new Set<string>([
  ...SETTINGS_CONTACT_KEYS,
  ...SETTINGS_BOOKING_KEYS,
  ...SETTINGS_COMMISSION_KEYS,
  ...SETTINGS_NOTIFY_KEYS,
  'notificationRules',
  'files',
  'id',
  'revision',
  'entries',
  'history',
]);

const SECTION_META: Record<
  ConfigurationSection,
  { title: string; subtitle: string; icon: ReactNode; singular: string; plural: string }
> = {
  options: {
    title: 'Categories & Equipment',
    subtitle: 'Manage vehicle categories and kitchen equipment options shown to owners',
    icon: <Layers className="w-4 h-4" />,
    singular: 'option',
    plural: 'options',
  },
  locations: {
    title: 'Locations / Cities',
    subtitle: 'Configure serviceable cities, areas, and listing acceptance by region',
    icon: <MapPin className="w-4 h-4" />,
    singular: 'location',
    plural: 'locations',
  },
  staff: {
    title: 'Admin Users & Roles',
    subtitle: 'Manage administrator access, super admin privileges, and role permissions',
    icon: <ShieldCheck className="w-4 h-4" />,
    singular: 'admin',
    plural: 'admins',
  },
  settings: {
    title: 'Platform Settings',
    subtitle: 'Global contact details, booking rules, commission rates, and notification templates',
    icon: <Settings className="w-4 h-4" />,
    singular: 'setting',
    plural: 'settings',
  },
  activity: {
    title: 'Activity Log',
    subtitle: 'Audit trail of admin actions, updates, and operational events',
    icon: <History className="w-4 h-4" />,
    singular: 'event',
    plural: 'events',
  },
};

function isTruthyFlag(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '')
    .trim()
    .toLowerCase();
  return s === 'yes' || s === 'true' || s === '1' || s === 'active';
}

function toDetailFields(row: Item, excludeKeys: Set<string>): DetailField[] {
  return Object.entries(row)
    .filter(([k, v]) => v != null && v !== '' && !excludeKeys.has(k))
    .map(([k, v]) => ({
      label: fieldLabel(k),
      value:
        k === 'status' ? (
          <StatusBadge status={v} />
        ) : k === 'active' ? (
          <StatusBadge status={v ? 'active' : 'inactive'} />
        ) : (
          show(k, v)
        ),
      mono: ['reference', 'created_at', 'updated_at', 'position', 'phone', 'mobile', 'whatsapp'].includes(
        k,
      ),
      span: ['description', 'areas', 'address', 'template', 'note', 'reason'].includes(k) ? 2 : 1,
    }));
}

function toPickFields(row: Item, keys: readonly string[]): DetailField[] {
  return keys
    .filter((k) => row[k] != null && row[k] !== '')
    .map((k) => ({
      label: fieldLabel(k),
      value: show(k, row[k]),
      mono: [
        'phone',
        'whatsapp',
        'monthDays',
        'advancePercent',
        'dueDays',
        'refundDays',
        'reminderDays',
        'holdMinutes',
        'minPhotos',
        'maxPhotos',
        'fileMB',
        'linkDays',
        'daily',
        'weekly',
        'monthly',
        'event',
      ].includes(k),
      span: k === 'address' || k === 'template' ? 2 : 1,
    }));
}

function RelatedEntriesAndHistory({
  row,
  onGo,
}: {
  row: Item;
  onGo: (section: string, id?: string, filters?: Filters, action?: string) => void;
}) {
  const entries = Array.isArray(row.entries) ? (row.entries as Item[]) : [];
  const history = Array.isArray(row.history) ? (row.history as Item[]) : [];

  if (!entries.length && !history.length) return null;

  return (
    <div className="flex flex-col gap-4 pt-2 border-t border-[#F1F5F9]">
      {entries.length > 0 && (
        <div>
          <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-2">
            Linked Entries
          </h4>
          <div className="divide-y divide-[#F1F5F9] rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC]">
            {entries.map((entry, idx) => (
              <div key={entry.id || idx} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-clean=""
                  onClick={() => onGo('finance', entry.id)}
                  className="text-left text-[13px] font-medium text-blue-700 hover:text-blue-800 hover:underline"
                >
                  {String(entry.reference)} · {show('kind', entry.kind)} · {show('amount', entry.amount)} ·{' '}
                  {show('status', entry.status)}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div>
          <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-2">
            History
          </h4>
          <div className="divide-y divide-[#F1F5F9] rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC]">
            {history.map((entry, idx) => (
              <div key={entry.id || idx} className="px-3.5 py-2.5 text-[12.5px] text-[#334155]">
                {show('history', entry)}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SettingsDetail({
  row,
  filters,
  can,
  onGo,
}: {
  row: Item;
  filters: Filters;
  can: (permission: string) => boolean;
  onGo: (section: string, id?: string, filters?: Filters, action?: string) => void;
}) {
  const contactFields = toPickFields(row, SETTINGS_CONTACT_KEYS);
  const bookingFields = toPickFields(row, SETTINGS_BOOKING_KEYS);
  const commissionFields = toPickFields(row, SETTINGS_COMMISSION_KEYS);
  const notifyFields = toPickFields(row, SETTINGS_NOTIFY_KEYS);
  const extraFields = toDetailFields(row, KNOWN_SETTINGS_KEYS);

  const rawRules =
    row.notificationRules &&
    typeof row.notificationRules === 'object' &&
    !Array.isArray(row.notificationRules)
      ? (row.notificationRules as Record<string, { recipients?: string; template?: string }>)
      : {};

  return (
    <div className="mvm-admin-clean flex flex-col gap-5">
      <AdminCard
        ariaLabel="Settings summary"
        title="Platform Settings"
        subtitle="Active configuration for bookings, commissions, and automated notifications"
        icon={<Settings className="w-4 h-4" />}
        badge={<StatusBadge status={row.status ?? 'active'} />}
        actions={
          <>
            <AdminButton
              variant="primary"
              size="sm"
              onClick={() => onGo('settings', String(row.id), filters, 'update')}
              icon={<Pencil className="w-3.5 h-3.5" />}
            >
              Edit
            </AdminButton>
            {can('activity') && (
              <AdminButton
                variant="ghost"
                size="sm"
                onClick={() => onGo('activity', undefined, { record: row.id })}
                icon={<History className="w-3.5 h-3.5" />}
              >
                Activity history
              </AdminButton>
            )}
          </>
        }
      >
        <div className="grid gap-5">
          {contactFields.length > 0 && (
            <section aria-label="Contact details">
              <div className="flex items-center gap-2 mb-3">
                <Phone className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  Contact &amp; Support
                </h4>
              </div>
              <AdminDetailGrid fields={contactFields} columns={3} />
            </section>
          )}

          {bookingFields.length > 0 && (
            <section aria-label="Booking and upload rules" className="pt-4 border-t border-[#F1F5F9]">
              <div className="flex items-center gap-2 mb-3">
                <Sliders className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  Booking, Handover &amp; Upload Rules
                </h4>
              </div>
              <AdminDetailGrid fields={bookingFields} columns={4} />
            </section>
          )}

          {commissionFields.length > 0 && (
            <section aria-label="Commission rules" className="pt-4 border-t border-[#F1F5F9]">
              <div className="flex items-center gap-2 mb-3">
                <Percent className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  Commission Rules
                </h4>
              </div>
              <AdminDetailGrid fields={commissionFields} columns={4} />
            </section>
          )}

          {(notifyFields.length > 0 || Object.keys(rawRules).length > 0) && (
            <section aria-label="Notification defaults and overrides" className="pt-4 border-t border-[#F1F5F9]">
              <div className="flex items-center gap-2 mb-3">
                <Bell className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  Notification Defaults &amp; Type Overrides
                </h4>
              </div>
              {notifyFields.length > 0 && <AdminDetailGrid fields={notifyFields} columns={3} />}

              <div className="mt-4 overflow-x-auto rounded-[10px] border border-[#E2E8F0]">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                      <th
                        scope="col"
                        className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]"
                      >
                        Notification Type
                      </th>
                      <th
                        scope="col"
                        className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]"
                      >
                        Recipients Override
                      </th>
                      <th
                        scope="col"
                        className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]"
                      >
                        Template Override
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] bg-white text-[12.5px]">
                    {NOTIFICATION_TYPES.map((nt) => {
                      const override = rawRules[nt.key];
                      const hasRecipients = Boolean(override?.recipients?.trim());
                      const hasTemplate = Boolean(override?.template?.trim());
                      return (
                        <tr key={nt.key} className="hover:bg-[#F8FAFC]">
                          <td className="px-3.5 py-2.5 font-medium text-[#0F172A]">{nt.label}</td>
                          <td className="px-3.5 py-2.5 text-[#334155]">
                            {hasRecipients ? (
                              override?.recipients
                            ) : (
                              <span className="text-[#94A3B8]">Uses default</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-[#334155] font-mono text-[12px]">
                            {hasTemplate ? (
                              override?.template
                            ) : (
                              <span className="font-sans text-[#94A3B8]">Uses default</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {extraFields.length > 0 && (
            <section aria-label="Additional settings" className="pt-4 border-t border-[#F1F5F9]">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-3">
                Additional Configuration
              </h4>
              <AdminDetailGrid fields={extraFields} columns={3} />
            </section>
          )}

          <RelatedEntriesAndHistory row={row} onGo={onGo} />
        </div>
      </AdminCard>
    </div>
  );
}

function StaffDetail({
  row,
  filters,
  can,
  onGo,
}: {
  row: Item;
  filters: Filters;
  can: (permission: string) => boolean;
  onGo: (section: string, id?: string, filters?: Filters, action?: string) => void;
}) {
  const granted = Array.isArray(row.permissions) ? row.permissions.map(String) : [];
  const isSuper = Boolean(row.super);
  const statusVal = row.status ?? (row.active ? 'active' : 'inactive');
  const metadataFields = toDetailFields(
    row,
    new Set(['files', 'id', 'revision', 'entries', 'history', 'permissions']),
  );

  return (
    <div className="mvm-admin-clean flex flex-col gap-5">
      <AdminCard
        ariaLabel="Admin user detail"
        title={String(row.name || row.reference || row.id)}
        subtitle={isSuper ? 'Super Administrator · Full platform privileges' : `${granted.length} assigned permissions`}
        icon={<ShieldCheck className="w-4 h-4" />}
        badge={
          <div className="flex items-center gap-2">
            {isSuper && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11.5px] font-semibold text-blue-700">
                <Shield className="w-3 h-3" aria-hidden="true" />
                Super Admin
              </span>
            )}
            <StatusBadge status={statusVal} />
          </div>
        }
        actions={
          <>
            <AdminButton
              variant="primary"
              size="sm"
              onClick={() => onGo('staff', String(row.id), filters, 'update')}
              icon={<Pencil className="w-3.5 h-3.5" />}
            >
              Edit
            </AdminButton>
            {can('activity') && (
              <AdminButton
                variant="ghost"
                size="sm"
                onClick={() => onGo('activity', undefined, { record: row.id })}
                icon={<History className="w-3.5 h-3.5" />}
              >
                Activity history
              </AdminButton>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <div>
            <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-2.5">
              Role &amp; Permission Scope
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {ALL_PERMISSIONS.map((perm) => {
                const enabled = isSuper || granted.includes(perm);
                return (
                  <div
                    key={perm}
                    className={`flex items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-[12.5px] ${
                      enabled
                        ? 'bg-blue-50/80 border-blue-200 text-[#0F172A] font-medium'
                        : 'bg-[#F8FAFC] border-[#F1F5F9] text-[#94A3B8]'
                    }`}
                  >
                    <span className="truncate">{fieldLabel(perm)}</span>
                    {enabled ? (
                      <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-700 text-white shrink-0">
                        <Check className="w-2.5 h-2.5" aria-hidden="true" />
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium shrink-0">Off</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {metadataFields.length > 0 && (
            <div className="pt-4 border-t border-[#F1F5F9]">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-3">
                Account Details
              </h4>
              <AdminDetailGrid fields={metadataFields} columns={3} />
            </div>
          )}

          <RelatedEntriesAndHistory row={row} onGo={onGo} />
        </div>
      </AdminCard>
    </div>
  );
}

function GenericConfigurationDetail({
  section,
  row,
  filters,
  can,
  onGo,
}: {
  section: Exclude<ConfigurationSection, 'settings' | 'staff'>;
  row: Item;
  filters: Filters;
  can: (permission: string) => boolean;
  onGo: (section: string, id?: string, filters?: Filters, action?: string) => void;
}) {
  const meta = SECTION_META[section];
  const canEdit = section === 'options' || section === 'locations';
  const statusVal =
    row.status ?? (section === 'activity' ? row.action || 'posted' : row.active ? 'active' : 'inactive');

  const title =
    section === 'options'
      ? String(row.label || row.name || row.id)
      : section === 'activity'
        ? String(row.reference || row.action || row.id)
        : String(row.name || row.reference || row.id);

  const subtitle =
    section === 'locations' && row.state
      ? String(row.state)
      : section === 'options' && row.group
        ? `${human(String(row.group))}${row.name ? ` · ${String(row.name)}` : ''}`
        : section === 'activity'
          ? [row.section ? human(String(row.section)) : '', row.admin ? String(row.admin) : '']
              .filter(Boolean)
              .join(' · ')
          : undefined;

  const targetSection =
    section === 'activity' && row.section
      ? row.section === 'vehicles'
        ? 'fleet'
        : String(row.section)
      : '';
  const canOpenTarget =
    Boolean(targetSection && row.record) && !hiddenAdminSections.has(targetSection) &&
    (can(targetSection) || (['fleet', 'drafts'].includes(targetSection) && can('vehicles')));

  const fields = toDetailFields(row, new Set(['files', 'id', 'revision', 'entries', 'history',
    ...(section === 'locations' ? ['icon'] : []),
  ]));
  const locationIcon = section === 'locations' ? (
    <CityLandmarkIcon landmarkId={locationLandmark(title, row.icon)} className="size-6" />
  ) : undefined;

  return (
    <div className={`mvm-admin-clean flex flex-col gap-5 ${section === 'locations' ? 'w-full max-w-4xl' : ''}`}>
      <AdminCard
        ariaLabel={`${meta.title} detail`}
        title={title}
        subtitle={subtitle}
        icon={locationIcon ?? meta.icon}
        badge={statusVal != null && statusVal !== '' ? <StatusBadge status={statusVal} /> : undefined}
        actions={
          <>
            {canEdit && (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => onGo(section, String(row.id), filters, 'update')}
                icon={<Pencil className="w-3.5 h-3.5" />}
              >
                Edit
              </AdminButton>
            )}
            {canOpenTarget && (
              <AdminButton
                variant="outline"
                size="sm"
                onClick={() => onGo(targetSection, String(row.record))}
                iconRight={<ExternalLink className="w-3.5 h-3.5" />}
              >
                Open {human(targetSection)}
              </AdminButton>
            )}
            {can('activity') && (
              <AdminButton
                variant="ghost"
                size="sm"
                onClick={() =>
                  onGo('activity', undefined, {
                    record: String(section === 'activity' && row.record ? row.record : row.id),
                  })
                }
                icon={<History className="w-3.5 h-3.5" />}
              >
                Activity history
              </AdminButton>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <AdminDetailGrid fields={fields} columns={3} />
          <RelatedEntriesAndHistory row={row} onGo={onGo} />
        </div>
      </AdminCard>
    </div>
  );
}

function optionPresentation(row: Item) {
  const key = String(row.name || row.id);
  return equipmentInfo(key, { [key]: { group: String(row.group || ''), label: typeof row.label === 'string' ? row.label : undefined } });
}

function VisibilitySwitch({ row, saving, onToggle, location = false }: { row: Item; saving?: boolean; location?: boolean; onToggle: (row: Item, enabled: boolean) => void }) {
  const enabled = row.status === 'active' && (location || row.visible !== 'no');
  const { label } = optionPresentation(row);
  return (
    <button
      type="button"
      data-clean=""
      role="switch"
      aria-label={location ? `Serve ${String(row.name)}` : `Show ${label} on the listing form`}
      aria-checked={enabled}
      disabled={saving}
      className="inline-flex items-center gap-2 rounded-lg px-1 py-1 text-xs font-medium text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60"
      onClick={(event) => {
        event.stopPropagation();
        onToggle(row, !enabled);
      }}
    >
      <span aria-hidden="true" className={`relative h-5 w-9 rounded-full ${enabled ? 'bg-blue-700' : 'bg-slate-500'}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-transform ${enabled ? 'translate-x-[18px]' : 'translate-x-0.5'} left-0`} />
      </span>
      <span>{enabled ? 'Enabled' : 'Disabled'}</span>
    </button>
  );
}

const EQUIPMENT_PAGE_SIZE = 12;

function OptionsCatalogue({
  data, optionPage, onOptionPageChange, visibilitySaving, onToggleVisibility, onSelect,
}: Pick<ConfigurationViewProps, 'data' | 'optionPage' | 'onOptionPageChange' | 'visibilitySaving' | 'onToggleVisibility' | 'onSelect'>) {
  const categories = data.rows.filter((row) => row.group === 'category');
  const equipment = data.rows.filter((row) => row.group !== 'category');
  const page = Math.min(optionPage, Math.max(0, Math.ceil(equipment.length / EQUIPMENT_PAGE_SIZE) - 1));
  const start = page * EQUIPMENT_PAGE_SIZE;

  function renderTile(row: Item, square: boolean) {
    const { Icon, label } = optionPresentation(row);
    return (
      <li
        key={row.id}
        className={`flex w-full max-w-40 min-w-0 flex-col items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white p-2 text-center ${square ? 'aspect-square' : ''}`}
      >
        <button
          type="button"
          data-clean=""
          aria-label={`Open ${label} settings`}
          title={label}
          onClick={() => onSelect(row)}
          className="flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-lg p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 hover:bg-slate-50"
        >
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700">
            <Icon className="size-4" />
          </span>
          <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-slate-900 [overflow-wrap:anywhere]">
            {label}
          </span>
        </button>
        <VisibilitySwitch row={row} saving={visibilitySaving} onToggle={onToggleVisibility} />
      </li>
    );
  }

  const grid = 'grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-3';
  return (
    <div className="mvm-admin-clean flex flex-col gap-4">
      <AdminCard title="Vehicle categories" ariaLabel="Vehicle categories" padding="sm">
        {categories.length ? <ul className={`${grid} max-w-lg`}>{categories.map((row) => renderTile(row, false))}</ul>
          : <p className="text-sm text-slate-600">No categories configured.</p>}
      </AdminCard>
      <AdminCard title="Equipment" ariaLabel="Equipment" padding="sm" footer={equipment.length > EQUIPMENT_PAGE_SIZE && (
        <AdminPagination page={page} count={equipment.length} pageSize={EQUIPMENT_PAGE_SIZE} onPageChange={onOptionPageChange} />
      )}>
        {equipment.length ? (
          <ul className={grid} aria-label="Equipment options">
            {equipment.slice(start, start + EQUIPMENT_PAGE_SIZE).map((row) => renderTile(row, true))}
          </ul>
        ) : <p className="text-sm text-slate-600">No equipment configured.</p>}
      </AdminCard>
    </div>
  );
}

function buildColumns(
  section: Exclude<ConfigurationSection, 'options'>,
  saving: boolean | undefined,
  onToggle: ConfigurationViewProps['onToggleVisibility'],
): AdminColumn<Item>[] {
  if (section === 'locations') {
    return [
      {
        key: 'city',
        header: 'City / District / State',
        render: (r) => (
          <div className="flex items-center gap-2">
            <CityLandmarkIcon landmarkId={locationLandmark(String(r.name), r.icon)} className="size-7 shrink-0" />
            <div>
              <span className="block font-semibold text-[#0F172A]">{String(r.name || r.city || r.id)}</span>
              <span className="text-[12px] text-[#64748B]">{[r.district, r.state].filter(Boolean).map(String).join(' · ')}</span>
            </div>
          </div>
        ),
      },
      {
        key: 'areas',
        header: 'Service areas',
        hideOnMobile: true,
        render: (r) => (
          <span className="text-[12.5px] text-[#475569] line-clamp-2 max-w-md block">
            {r.areas ? String(r.areas) : r.description ? String(r.description) : '—'}
          </span>
        ),
      },
      {
        key: 'accepts',
        header: 'New Listings',
        hideOnMobile: true,
        render: (r) =>
          r.accepts != null && r.accepts !== '' ? (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-medium border ${
                isTruthyFlag(r.accepts)
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]'
              }`}
            >
              {isTruthyFlag(r.accepts) ? 'Accepting' : 'Paused'}
            </span>
          ) : (
            '—'
          ),
      },
      {
        key: 'status',
        header: 'Service availability',
        render: (r) => <VisibilitySwitch location row={r} saving={saving} onToggle={onToggle} />,
      },
    ];
  }

  if (section === 'staff') {
    return [
      {
        key: 'name',
        header: 'Administrator',
        render: (r) => (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[#0F172A]">{String(r.name || r.id)}</span>
            {Boolean(r.super) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                <Shield className="w-3 h-3" aria-hidden="true" />
                Super Admin
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'permissions',
        header: 'Permissions',
        render: (r) => {
          if (r.super) {
            return <span className="text-[12.5px] font-medium text-blue-700">All permissions</span>;
          }
          const perms = Array.isArray(r.permissions) ? r.permissions.map(String) : [];
          if (!perms.length) {
            return <span className="text-[12.5px] text-[#94A3B8]">No permissions</span>;
          }
          const preview = perms.slice(0, 3).map((p) => fieldLabel(p));
          const remaining = perms.length - preview.length;
          return (
            <div className="flex items-center gap-1.5 flex-wrap">
              {preview.map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 text-[11.5px] text-[#334155]"
                >
                  {label}
                </span>
              ))}
              {remaining > 0 && (
                <span className="text-[11.5px] font-medium text-[#64748B]">+{remaining} more</span>
              )}
            </div>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        render: (r) => <StatusBadge status={r.status || (r.active ? 'active' : 'inactive')} />,
      },
    ];
  }

  if (section === 'activity') {
    return [
      {
        key: 'created_at',
        header: 'Time (IST)',
        render: (r) => (
          <div className="whitespace-nowrap">
            <span className="text-[12.5px] font-medium text-[#0F172A] block tabular-nums">
              {formatShortDate(r.created_at || r.time)}
            </span>
            <span className="text-[11.5px] text-[#64748B] tabular-nums">
              {show('created_at', r.created_at || r.time)}
            </span>
          </div>
        ),
      },
      {
        key: 'action',
        header: 'Action',
        render: (r) => (
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={r.action || r.status || 'posted'} />
            {r.section ? (
              <span className="text-[12px] font-medium text-[#475569]">
                {human(String(r.section))}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        key: 'admin',
        header: 'Admin',
        hideOnMobile: true,
        render: (r) => (
          <span className="text-[12.5px] font-medium text-[#334155]">
            {String(r.admin || r.admin_id || '—')}
          </span>
        ),
      },
      {
        key: 'record',
        header: 'Record & Summary',
        render: (r) => (
          <div className="min-w-0 max-w-md">
            {(r.reference || r.record) ? (
              <span className={`${ADMIN_MONO_TAG_CLASS} inline-block mb-1`}>
                {String(r.reference || r.record)}
              </span>
            ) : null}
            <p className="text-[12.5px] text-[#475569] truncate">
              {[r.note, r.reason, r.details, r.name].filter(Boolean).map(String).join(' · ') || '—'}
            </p>
          </div>
        ),
      },
    ];
  }

  return [
    {
      key: 'name',
      header: 'Setting',
      render: (r) => (
        <span className="font-semibold text-[#0F172A]">
          {String(r.name || r.reference || 'Platform Settings')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status || 'active'} />,
    },
  ];
}

export function ConfigurationView({
  section,
  data,
  row,
  path,
  filters,
  filterKeys,
  page,
  can,
  onFilter,
  onSelect,
  onOpenAction,
  onGo,
  optionPage,
  onOptionPageChange,
  visibilitySaving,
  onToggleVisibility,
}: ConfigurationViewProps) {
  if (row) {
    if (section === 'settings') {
      return <SettingsDetail row={row} filters={filters} can={can} onGo={onGo} />;
    }
    if (section === 'staff') {
      return <StaffDetail row={row} filters={filters} can={can} onGo={onGo} />;
    }
    return (
      <GenericConfigurationDetail
        section={section}
        row={row}
        filters={filters}
        can={can}
        onGo={onGo}
      />
    );
  }

  if (section === 'options') {
    return <OptionsCatalogue
      data={data} optionPage={optionPage} onOptionPageChange={onOptionPageChange}
      visibilitySaving={visibilitySaving} onToggleVisibility={onToggleVisibility} onSelect={onSelect}
    />;
  }

  if (section === 'settings') {
    return (
      <div className="mvm-admin-clean flex flex-col gap-5">
        <AdminCard
          ariaLabel="Platform settings"
          title="Platform Settings"
          subtitle="Global contact details, booking rules, commission rates, and notification templates"
          icon={<Settings className="w-4 h-4" />}
        >
          <div className="py-10 text-center">
            <div className="w-11 h-11 rounded-[10px] bg-blue-50 border border-blue-200 text-blue-600 inline-flex items-center justify-center mb-3">
              <Settings className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-[14px] font-semibold text-[#0F172A]">
              Platform settings have not been configured yet
            </p>
            <p className="text-[13px] text-[#64748B] mt-1 max-w-md mx-auto">
              Add default contact information, booking hold and refund windows, commission rules,
              and local email notification templates.
            </p>
            <div className="mt-4 flex justify-center">
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => onOpenAction('add')}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Configure settings
              </AdminButton>
            </div>
          </div>
        </AdminCard>
      </div>
    );
  }

  const meta = SECTION_META[section];
  const columns: AdminColumn<Item>[] = [
    ...buildColumns(section, visibilitySaving, onToggleVisibility),
    {
      key: 'open',
      header: '',
      align: 'right',
      render: (r) => (
        <AdminButton
          variant="outline"
          size="xs"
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
    <div className={`mvm-admin-clean flex flex-col ${section === 'locations' ? 'w-full max-w-4xl gap-2' : 'gap-5'}`}>
      {section !== 'locations' && <FilterToolbar
        section={section}
        path={path}
        filters={filters}
        filterKeys={filterKeys}
        report={false}
        choicesMap={data.choices}
        onApply={onFilter}
        onReset={() => onFilter({})}
      />}
      {section === 'locations' && can('locations') && (
        <div className="flex">
          <AdminButton variant="primary" size="xs" onClick={() => onOpenAction('add')} icon={<Plus size={13} />}>
            Add location
          </AdminButton>
        </div>
      )}

      <AdminCard
        ariaLabel={meta.title}
        title={meta.title}
        subtitle={section === 'locations' ? undefined : meta.subtitle}
        headerClassName={section === 'locations' ? '!py-2.5' : undefined}
        icon={meta.icon}
        badge={
          <span className="font-mono text-[12px] font-medium text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 tabular-nums">
            {data.count} {data.count === 1 ? meta.singular : meta.plural}
          </span>
        }
        actions={
          section === 'staff' && can('activity') ? (
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => onGo('activity')}
              icon={<Activity className="w-3.5 h-3.5" />}
            >
              Activity history
            </AdminButton>
          ) : undefined
        }
        padding="none"
        footer={
          data.count > 15 ? (
            <AdminPagination
              page={page}
              count={data.count}
              onPageChange={(nextPage) => onFilter({ ...filters, page: String(nextPage) })}
            />
          ) : undefined
        }
      >
        <AdminDataTable
          className={section === 'locations' ? '[&_:is(th,td)]:!py-2 [&>div>div]:!p-3' : undefined}
          ariaLabel={`${meta.title} table`}
          columns={columns}
          rows={data.rows}
          rowKey={(r) => r.id}
          onRowClick={onSelect}
          emptyState={{
            icon:
              section === 'locations' ? (
                <Building2 className="w-5 h-5" />
              ) : (
                meta.icon
              ),
            title: section === 'locations' ? 'No service locations yet' : `No matching ${meta.plural}`,
            description:
              section === 'locations' ? undefined : section === 'activity'
                ? 'Try adjusting your admin, record, action, or date range filters.'
                : `No ${meta.plural} match the current filter criteria.`,
          }}
          mobileRender={(r) => (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[14px] text-[#0F172A] truncate">
                    {section === 'activity'
                        ? String(r.action ? human(String(r.action)) : r.reference || r.id)
                        : String(r.name || r.reference || r.id)}
                  </p>
                  <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
                    {section === 'locations'
                        ? [r.district, r.state].filter(Boolean).map(String).join(' · ')
                        : section === 'staff'
                          ? r.super
                            ? 'Super Admin'
                            : `${Array.isArray(r.permissions) ? r.permissions.length : 0} permissions`
                          : [
                              r.admin ? String(r.admin) : '',
                              r.section ? human(String(r.section)) : '',
                              r.created_at ? formatShortDate(r.created_at) : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                  </p>
                </div>
                {section === 'locations' ? <VisibilitySwitch location row={r} saving={visibilitySaving} onToggle={onToggleVisibility} /> : (
                <StatusBadge
                  status={
                    section === 'activity'
                      ? r.action || r.status || 'posted'
                      : r.status || (r.active ? 'active' : 'inactive')
                  }
                />
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11.5px] text-[#64748B] truncate">
                  {section === 'locations' && r.accepts != null
                    ? isTruthyFlag(r.accepts)
                      ? 'Accepting new listings'
                      : 'Listings paused'
                    : section === 'activity' && (r.note || r.reason || r.record)
                      ? String(r.note || r.reason || r.record)
                      : ''}
                </span>
                <AdminButton
                  variant="outline"
                  size="xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(r);
                  }}
                >
                  Open
                </AdminButton>
              </div>
            </div>
          )}
        />
      </AdminCard>
    </div>
  );
}
