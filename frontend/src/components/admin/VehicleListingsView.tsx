import { useEffect, useRef, useState } from 'react';
import { ArrowRight, FileEdit, Star, Truck } from 'lucide-react';
import { human } from '../../services/admin';
import {
  choices,
  show,
  type Filters,
  type Item,
  type ResponseData,
} from '../../services/operations';
import { AdminPagination } from './AdminPagination';
import { AdminSelect } from './AdminSelect';
import { StatusBadge } from './StatusBadge';
import { formatShortDate } from './adminUi';
import { AdminButton } from './ui/AdminButton';
import { AdminCard } from './ui/AdminCard';
import { AdminDataTable, type AdminColumn } from './ui/AdminDataTable';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS, ADMIN_MONO_TAG_CLASS } from './ui/tokens';

export function VehicleListingsView({
  section,
  data,
  filters,
  filterKeys,
  page,
  onFilter,
  onSelect,
}: {
  section: string;
  data: ResponseData;
  filters: Filters;
  filterKeys: string[];
  page: number;
  onFilter: (next: Filters) => void;
  onSelect: (r: Item) => void;
}) {
  const isDrafts = section === 'drafts';
  const showCity = filterKeys.includes('city');

  const filterSearch = filters.search || '';
  const [prevFilterSearch, setPrevFilterSearch] = useState(filterSearch);
  const [searchText, setSearchText] = useState(filterSearch);
  if (filterSearch !== prevFilterSearch) {
    setPrevFilterSearch(filterSearch);
    setSearchText(filterSearch);
  }

  const latestRef = useRef({ filters, onFilter });
  useEffect(() => {
    latestRef.current = { filters, onFilter };
  });

  useEffect(() => {
    const current = latestRef.current.filters.search || '';
    if (searchText === current) return;
    const timer = setTimeout(() => {
      latestRef.current.onFilter({
        ...latestRef.current.filters,
        search: searchText,
        page: '0',
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const rawStatusOptions = (choices(isDrafts ? 'drafts' : 'fleet', 'status') || '')
    .split('|')
    .filter(Boolean)
    .map((v) => ({ id: v, label: v === 'saved_draft' ? 'Saved drafts' : human(v) }));
  const currentStatus = filters.status || '';
  const statusOptions = [
    { id: '', label: isDrafts ? 'All non-archived' : 'All' },
    ...(currentStatus && !rawStatusOptions.some((o) => o.id === currentStatus)
      ? [
          {
            id: currentStatus,
            label:
              currentStatus === 'submitted,under_review'
                ? 'Pending Approvals'
                : currentStatus.split(',').map(human).join(' / '),
          },
        ]
      : []),
    ...rawStatusOptions,
  ];

  const categoryOptions = [
    { id: '', label: 'All' },
    ...(data.choices.category?.length
      ? data.choices.category
      : (choices('fleet', 'category') || '')
          .split('|')
          .filter(Boolean)
          .map((v) => ({ id: v, label: human(v) }))),
  ];

  const columns: AdminColumn<Item>[] = [
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (r) => {
        const title = String(r.title || r.name || r.reference || r.id);
        const category = r.category ? human(String(r.category)) : null;
        return (
          <div className="flex items-center gap-3 min-w-0">
            {r.photo ? (
              <img
                src={'/api/admin/photos/' + String(r.photo)}
                alt=""
                className="w-16 h-11 rounded-[8px] object-cover border border-[#E2E8F0] shrink-0 bg-[#F8FAFC]"
              />
            ) : (
              <div
                className="w-16 h-11 rounded-[8px] border border-[#E2E8F0] bg-[#EFF6FF] flex items-center justify-center text-[#1D4ED8] shrink-0"
                aria-hidden="true"
              >
                <Truck className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[#0F172A] truncate">{title}</p>
              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                {r.reference != null && (
                  <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference)}</span>
                )}
                {category && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155]">
                    {category}
                  </span>
                )}
                {r.featured != null && r.featured !== '' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                    <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
                    <span>Featured #{String(r.featured)}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'owner',
      header: 'Owner & City',
      hideOnMobile: true,
      render: (r) => {
        const ownerName = r.full_name || r.owner_name;
        const city = r.city ? String(r.city) : null;
        return (
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[#0F172A] truncate">
              {ownerName ? String(ownerName) : '—'}
            </p>
            <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
              {[city, r.created_at ? formatShortDate(r.created_at) : ''].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>
        );
      },
    },
    {
      key: isDrafts ? 'notes' : 'rates',
      header: isDrafts ? 'Notes' : 'Rates',
      render: (r) => {
        const content = isDrafts ? String(r.notes || '—') : r.prices ? show('prices', r.prices) : 'Rates not set';
        return <span className="text-[12.5px] text-[#64748B]">{content}</span>;
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => {
        const statusVal = r.status || (r.active ? 'active' : 'inactive');
        const sub = [
          r.approval ? human(String(r.approval)) : '',
          r.publication ? human(String(r.publication)) : '',
          r.saved_draft ? 'Draft saved' : '',
          r.verification ? `Docs: ${human(String(r.verification))}` : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge status={statusVal} />
            {sub && <span className="text-[11.5px] text-[#64748B]">{sub}</span>}
          </div>
        );
      },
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
            onSelect(r);
          }}
          iconRight={<ArrowRight className="w-3.5 h-3.5" />}
        >
          Open
        </AdminButton>
      ),
    },
  ];

  return (
    <div className="mvm-admin-clean flex flex-col gap-5">
      <AdminCard
        padding="md"
        ariaLabel={isDrafts ? 'Filter vehicle drafts' : 'Filter vehicles'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (searchText !== (filters.search || '')) {
              onFilter({ ...filters, search: searchText, page: '0' });
            }
          }}
          className="grid sm:grid-cols-2 xl:grid-cols-5 gap-3.5 items-end"
        >
          <label className={`xl:col-span-2 flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
            <span>Search</span>
            <input
              data-clean=""
              placeholder="Vehicle, owner or reference"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </label>

          <div className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
            <span>Status</span>
            <AdminSelect
              ariaLabel="Status"
              value={currentStatus}
              options={statusOptions}
              onChange={(nextVal) => onFilter({ ...filters, status: nextVal, page: '0' })}
            />
          </div>

          {showCity && (
            <div className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
              <span>City</span>
              <AdminSelect
                value={filters.city || ''}
                options={[{ id: '', label: 'All' }, ...(data.choices.city || [])]}
                onChange={(nextVal) => onFilter({ ...filters, city: nextVal, page: '0' })}
              />
            </div>
          )}

          <div className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
            <span>Category</span>
            <AdminSelect
              value={filters.category || ''}
              options={categoryOptions}
              onChange={(nextVal) => onFilter({ ...filters, category: nextVal, page: '0' })}
            />
          </div>
        </form>
      </AdminCard>

      <AdminCard
        ariaLabel={isDrafts ? 'Vehicle drafts' : 'Vehicle listings'}
        title={isDrafts ? 'Draft Listings' : 'Fleet Directory'}
        icon={isDrafts ? <FileEdit className="w-4 h-4" /> : <Truck className="w-4 h-4" />}
        badge={
          <span className="font-mono text-[12px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-0.5 rounded-full border border-[#BFDBFE] tabular-nums">
            {data.count} {data.count === 1 ? 'vehicle' : 'vehicles'}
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
          ariaLabel={isDrafts ? 'Vehicle drafts table' : 'Vehicle listings table'}
          columns={columns}
          rows={data.rows}
          rowKey={(r) => r.id}
          onRowClick={onSelect}
          emptyState={{
            icon: isDrafts ? <FileEdit className="w-5 h-5" /> : <Truck className="w-5 h-5" />,
            title: 'No matching vehicles',
            description: 'Try adjusting your filters or switching vehicle views above.',
          }}
          mobileRender={(r) => {
            const title = String(r.title || r.name || r.reference || r.id);
            const ownerName = r.full_name || r.owner_name;
            const category = r.category ? human(String(r.category)) : null;
            const city = r.city ? String(r.city) : null;
            const summary = isDrafts ? String(r.notes || '') : r.prices ? show('prices', r.prices) : '';
            const statusVal = r.status || (r.active ? 'active' : 'inactive');

            return (
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  {r.photo ? (
                    <img
                      src={'/api/admin/photos/' + String(r.photo)}
                      alt=""
                      className="w-16 h-12 rounded-[8px] object-cover border border-[#E2E8F0] shrink-0 bg-[#F8FAFC]"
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
                      {r.reference != null && (
                        <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference)}</span>
                      )}
                      {category && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155]">
                          {category}
                        </span>
                      )}
                    </div>
                    <p className="text-[14px] font-semibold text-[#0F172A] mt-1 truncate">{title}</p>
                    <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
                      {[ownerName, city, r.created_at ? formatShortDate(r.created_at) : '']
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                  <div className="min-w-0">
                    <StatusBadge status={statusVal} />
                    {summary && (
                      <p className="text-[12px] font-medium text-[#0F172A] tabular-nums mt-1 truncate">
                        {isDrafts ? 'Notes: ' : ''}{summary}
                      </p>
                    )}
                  </div>
                  <AdminButton
                    variant="outline"
                    size="xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(r);
                    }}
                    iconRight={<ArrowRight className="w-3.5 h-3.5" />}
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
