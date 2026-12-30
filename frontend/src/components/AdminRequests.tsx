import { exportAdminExcel } from '../services/adminExcel';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Inbox,
  Download,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { admin, human, type Detail, type Row } from '../services/admin';
import { AdminPagination } from './admin/AdminPagination';
import { AdminSelect } from './admin/AdminSelect';
import { StatusBadge } from './admin/StatusBadge';
import { RequestDetailView } from './admin/requests/RequestDetailView';
import { AdminButton } from './admin/ui/AdminButton';
import { AdminBreadcrumbs } from './admin/ui/AdminBreadcrumbs';
import { AdminHeaderActions } from './admin/layout/AdminShell';
import { AdminCard } from './admin/ui/AdminCard';
import { AdminDataTable, type AdminColumn } from './admin/ui/AdminDataTable';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS, ADMIN_MONO_TAG_CLASS } from './admin/ui/tokens';

export { AdminGate } from './admin/auth/AdminAuthScreen';

const TRANSITION_KEYS = [
  'under_review',
  'approved',
  'rejected',
  'more_info_required',
  'published',
  'inactive',
  'archived',
];
const statuses = ['saved_draft', 'submitted', ...TRANSITION_KEYS];

export function AdminRequests({ initialId, location, access, onDetailChange, fleetLinks }: {
  initialId?: string;
  location?: string;
  access: string[];
  onDetailChange?: (opened: boolean) => void;
  fleetLinks?: ReactNode;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [cities, setCities] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [messages, setMessages] = useState<{ id: string; listing_id: string; read_at: string }[]>([]);
  const [filters, setFilters] = useState({ status: '', city: '', category: '' });
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<Detail>();
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const detailOpen = Boolean(detail);
  useEffect(() => {
    onDetailChange?.(detailOpen);
  }, [detailOpen, onDetailChange]);
  const url = 'ops/fleet?' + new URLSearchParams({
    ...filters,
    city: location ?? filters.city,
    search,
    page: String(page),
  });
  type Result = { count: number; rows: Row[]; choices: Record<string, { id: string }[]> };

  async function load(id?: string, body?: object) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = id ? await admin<Detail>('requests/' + id, body) : undefined;
      if (result && body) {
        setDetail(result);
        setNotice('Saved');
        if (result.editToken) window.scrollTo(0, 0);
        return true;
      }
      if (id) {
        for (const m of messages.filter((v) => v.listing_id === id && !v.read_at)) {
          await admin('read/' + m.id, {});
        }
      }
      setDetail(result);
      const resultPage = await admin<Result>(url);
      setRows(resultPage.rows);
      setCount(resultPage.count);
      setMessages(await admin<typeof messages>('notifications'));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let live = true;
    Promise.all([
      admin<Result>(url),
      admin<typeof messages>('notifications'),
      initialId ? admin<Detail>('requests/' + initialId) : undefined,
    ])
      .then(([list, notes, initial]) => {
        if (live) {
          setDetail(initial);
          setRows(list.rows);
          setCount(list.count);
          setCities(list.choices.city.map((c) => c.id));
          setCategories(list.choices.category.map((c) => c.id));
          setMessages(notes);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [initialId, url]);

  const shown = rows;
  const unread = messages.filter((m) => !m.read_at);

  const columns: AdminColumn<Row>[] = [
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (r) => (
        <div className="flex items-center gap-3 min-w-0">
          {r.photo ? (
            <img
              className="rounded-[8px] object-cover w-16 h-12 border border-[#E2E8F0] shrink-0 bg-[#F8FAFC]"
              src={'/api/admin/photos/' + r.photo}
              alt=""
            />
          ) : (
            <div
              className="w-16 h-12 rounded-[8px] border border-[#E2E8F0] bg-[#EFF6FF] flex items-center justify-center text-[#1D4ED8] shrink-0"
              aria-hidden="true"
            >
              <Truck className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-[#0F172A] truncate">{r.title}</p>
            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              <span className={ADMIN_MONO_TAG_CLASS}>{r.reference}</span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155]">
                {human(r.category)}
              </span>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner & Submitted',
      hideOnMobile: true,
      render: (r) => (
        <div>
          <p className="text-[13px] font-medium text-[#0F172A]">{r.full_name}</p>
          <p className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
            {r.city} · {new Date(r.submitted_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusBadge status={r.status} pulse={unread.some((m) => m.listing_id === r.id)} />
      ),
    },
    {
      key: 'action',
      header: <span className="sr-only">Action</span>,
      align: 'right',
      render: (r) => (
        <AdminButton
          variant="outline"
          size="xs"
          onClick={(e) => {
            e.stopPropagation();
            void load(r.id);
          }}
          iconRight={<ArrowRight className="w-3.5 h-3.5" />}
        >
          Open request
        </AdminButton>
      ),
    },
  ];

  return (
    <fieldset
      className="mvm-admin-clean min-w-0 flex flex-col gap-5 border-0 p-0 m-0"
      disabled={busy}
    >
      {detail && !initialId && (
        <AdminHeaderActions>
          <AdminButton variant="secondary" size="sm" aria-label="Reload" disabled={busy}
            onClick={() => load(detail.listing.id)}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />}>
            <span className="hidden md:inline">Reload</span>
          </AdminButton>
        </AdminHeaderActions>
      )}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        {detail ? (
          !initialId && <AdminBreadcrumbs items={[
            { label: 'Listing Requests', onSelect: () => { void load(); } },
            { label: detail.listing.reference },
          ]} />
        ) : (
          <div className="flex items-center gap-2.5">
            <h2 className="text-[18px] font-semibold text-[#0F172A] tracking-[-0.015em]">
              Listing requests
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[11.5px] font-semibold text-[#1D4ED8] tabular-nums">
              {unread.length} new
            </span>
          </div>
        )}

        <div className="flex items-center gap-3 ml-auto">
          {(busy || notice) && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#1D4ED8]"
            >
              {!busy && notice && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{busy ? 'Loading…' : notice}</span>
            </span>
          )}
          {!detail && access.includes('export') && <AdminButton size="sm" variant="secondary" loading={exporting}
            icon={<Download size={15} />} onClick={() => { setExporting(true); void exportAdminExcel(url, 'vehicle-listings')
              .catch((failure: Error) => setError(failure.message)).finally(() => setExporting(false)); }}>Download as Excel</AdminButton>}
          {!detail && <AdminButton
            variant="secondary"
            size="sm"
            onClick={() => load()}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />}
          >
            Reload
          </AdminButton>}
        </div>
      </div>

      {error && (
        <div
          className="sticky top-0 bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] rounded-[10px] px-4 py-3 z-10 flex items-center justify-between gap-3 text-[13px]"
          role="alert"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </span>
          <AdminButton variant="danger" size="xs" onClick={() => load(detail?.listing.id)}>
            Reload request
          </AdminButton>
        </div>
      )}

      {detail ? (
        <RequestDetailView
          key={detail.listing.id}
          d={detail}
          busy={busy}
          error={error}
          access={access}
          fail={setError}
          fleetLinks={fleetLinks}
          onUpdated={(updated) => {
            setDetail((current) => current?.listing.id === updated.listing.id ? updated : current);
            setNotice('Saved');
          }}
          save={(action, fields) =>
            load(detail.listing.id, { action, revision: detail.listing.revision, ...fields })
          }
        />
      ) : (
        <div className="flex flex-col gap-5">
          <AdminCard padding="md" ariaLabel="Filter listing requests">
            <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-3.5 items-end">
              <label className={`xl:col-span-2 flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                <span>Search</span>
                <input
                  data-clean=""
                  placeholder="Vehicle, owner or reference"
                  value={search}
                  onChange={(e) => {
                    setPage(0);
                    setSearch(e.target.value);
                  }}
                  className={ADMIN_INPUT_CLASS}
                />
              </label>
              {(['status', 'city', 'category'] as const).filter((k) => k !== 'city' || location === undefined).map((k) => (
                <div key={k} className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                  <span>{human(k)}</span>
                  <AdminSelect
                    ariaLabel={human(k)}
                    value={filters[k]}
                    onChange={(nextVal) => {
                      setPage(0);
                      setFilters({ ...filters, [k]: nextVal });
                    }}
                    options={[
                      { id: '', label: 'All' },
                      ...(k === 'status' ? statuses : k === 'city' ? cities : categories).map(
                        (v) => ({
                          id: v,
                          label: v === 'saved_draft' ? 'Saved drafts' : human(v),
                        }),
                      ),
                    ]}
                  />
                </div>
              ))}
            </div>
          </AdminCard>

          <AdminCard
            ariaLabel="Listing requests queue"
            title="Approval Queue"
            icon={<Inbox className="w-4 h-4" />}
            badge={
              <span className="font-mono text-[12px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-0.5 rounded-full border border-[#BFDBFE] tabular-nums">
                {count} {count === 1 ? 'request' : 'requests'} · Newest first
              </span>
            }
            padding="none"
            footer={<AdminPagination page={page} count={count} onPageChange={setPage} />}
          >
            <AdminDataTable
              ariaLabel="Approval queue table"
              columns={columns}
              rows={shown}
              rowKey={(r) => r.id}
              onRowClick={(r) => void load(r.id)}
              emptyState={
                busy
                  ? undefined
                  : {
                      icon: <Inbox className="w-5 h-5" />,
                      title: 'No matching listing requests',
                      description: 'New owner vehicle submissions will appear here for review.',
                    }
              }
              mobileRender={(r) => (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    {r.photo ? (
                      <img
                        className="rounded-[8px] object-cover w-16 h-12 border border-[#E2E8F0] shrink-0 bg-[#F8FAFC]"
                        src={'/api/admin/photos/' + r.photo}
                        alt=""
                      />
                    ) : (
                      <div
                        className="w-16 h-12 rounded-[8px] border border-[#E2E8F0] bg-[#EFF6FF] flex items-center justify-center text-[#1D4ED8] shrink-0"
                        aria-hidden="true"
                      >
                        <Truck className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={ADMIN_MONO_TAG_CLASS}>{r.reference}</span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155]">
                          {human(r.category)}
                        </span>
                      </div>
                      <p className="text-[14px] font-semibold text-[#0F172A] mt-1 truncate">
                        {r.title}
                      </p>
                      <p className="text-[12px] text-[#64748B] mt-0.5">
                        {r.full_name} · {r.city} ·{' '}
                        {new Date(r.submitted_at).toLocaleDateString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                    <StatusBadge
                      status={r.status}
                      pulse={unread.some((m) => m.listing_id === r.id)}
                    />
                    <AdminButton
                      variant="outline"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation();
                        void load(r.id);
                      }}
                      iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Open request
                    </AdminButton>
                  </div>
                </div>
              )}
            />
          </AdminCard>
        </div>
      )}
    </fieldset>
  );
}
