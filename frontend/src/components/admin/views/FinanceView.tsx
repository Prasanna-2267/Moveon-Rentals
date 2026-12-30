import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  MapPin,
  MessageSquare,
  Printer,
  Receipt,
  RefreshCw,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { admin, human } from '../../../services/admin';
import { fieldLabel, show, type Filters, type Item, type ResponseData } from '../../../services/operations';
import { AdminPagination } from '../AdminPagination';
import { AdminSelect } from '../AdminSelect';
import { StatusBadge } from '../StatusBadge';
import { cancellationLabel } from '../../../services/bookingCancellation';
import { formatMetricValue, formatShortDate } from '../adminUi';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import { AdminDataTable, type AdminColumn } from '../ui/AdminDataTable';
import { AdminDetailGrid, type DetailField } from '../ui/AdminDetailGrid';
import { AdminSegmentedTabs, type SegmentedTabItem } from '../ui/AdminSegmentedTabs';
import { ADMIN_LABEL_CLASS, ADMIN_MONO_TAG_CLASS, ADMIN_RADII } from '../ui/tokens';
import { FinanceLedgerFilters } from './FinanceLedgerFilters';
import { PaymentWorkspace } from './PaymentWorkspace';
import { FinanceSections } from './FinanceSections';

export interface FinanceViewProps {
  data: ResponseData;
  row?: Item;
  path: string;
  filters: Filters;
  page: number;
  can: (k: string) => boolean;
  onFilter: (next: Filters) => void;
  onGo: (section: string, id?: string, filters?: Filters, action?: string, seed?: Partial<Item>) => void;
  onOpenAction?: (action: string) => void;
  onSelect: (r: Item) => void;
  onError?: (e: Error) => void;
  onPaymentRecorded: (reference?: string) => void;
}

const FINANCE_TABS: SegmentedTabItem[] = [
  { id: 'records', label: 'Payment Records', icon: <Receipt className="w-3.5 h-3.5" /> },
  { id: 'commissions', label: 'Commissions', icon: <BarChart3 className="w-3.5 h-3.5" /> },
  { id: 'payouts', label: 'Owner Payouts', icon: <Wallet className="w-3.5 h-3.5" /> },
  { id: 'adjustments', label: 'Additional Charges / Refunds', icon: <RefreshCw className="w-3.5 h-3.5" /> },
  { id: 'reports', label: 'Financial reports', icon: <FileText className="w-3.5 h-3.5" /> },
];

const SETTLEABLE_STATUSES = new Set(['pending', 'processing', 'on_hold', 'failed']);
const RECEIPT_STATUSES = new Set(['received', 'paid', 'refunded']);

function GatewayBadge({ row }: { row: Item }) {
  if (!row.gateway_status) return null;
  return <span className="inline-flex w-fit rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
    {row.gateway_status === 'needs_review' ? 'Razorpay · needs review' : 'Razorpay · verified'}
  </span>;
}

const FINANCE_REPORT_METRICS = [
  'Payments collected',
  'Commission earned',
  'Unpaid balances',
  'Deposits held',
  'Deposit refunds due',
  'Cancelled rental refunds due',
  'Cancelled booking deposits held',
  'Cancelled bookings',
  'Pending payouts',
];

const ALERT_FINANCE_METRICS = new Set([
  'Unpaid balances',
  'Deposit refunds due',
  'Cancelled rental refunds due',
  'Cancelled booking deposits held',
  'Pending payouts',
]);

const HIGHLIGHT_FINANCE_METRICS = new Set([
  'Commission earned',
  'Payments collected',
]);

const MONO_KEYS = new Set([
  'reference',
  'amount',
  'balance',
  'ownerShare',
  'transaction',
  'date',
  'booking_id',
  'owner_id',
  'customer_id',
  'listing_id',
  'enquiry_id',
  'created_at',
  'updated_at',
]);

function getActiveFinanceTab(filters: Filters): string {
  if (filters.report === '1') {
    return filters.metric === 'Commission earned' ? 'commissions' : 'reports';
  }
  if (filters.group === '0') return 'deposits';
  if (filters.group === '2') return 'payouts';
  if (filters.group === '3') return 'adjustments';
  return 'records';
}

function getFiltersForFinanceTab(tabId: string): Filters {
  switch (tabId) {
    case 'deposits':
      return { group: '0' };
    case 'commissions':
      return { report: '1', metric: 'Commission earned' };
    case 'payouts':
      return { group: '2' };
    case 'adjustments':
      return { group: '3' };
    case 'reports':
      return { report: '1' };
    default:
      return {};
  }
}

export function FinanceDetailView({
  row,
  filters,
  can,
  onGo,
  onOpenAction,
  onError,
}: {
  row: Item;
  filters: Filters;
  can: (k: string) => boolean;
  onGo: (section: string, id?: string, filters?: Filters, action?: string, seed?: Partial<Item>) => void;
  onOpenAction?: (action: string) => void;
  onError?: (e: Error) => void;
}) {
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);
  const [proofError, setProofError] = useState('');

  const status = String(row.status || '');
  const canSettle = row.kind === 'payout' && can('recordFinance') && SETTLEABLE_STATUSES.has(status);
  const isReceipt = RECEIPT_STATUSES.has(status);
  const headingLabel = row.gateway_status ? 'Razorpay payment receipt' : isReceipt ? 'Transaction receipt' : 'Transaction record';

  const files = Array.isArray(row.files) ? row.files : [];
  const entries = Array.isArray(row.entries) ? (row.entries as Item[]) : [];
  const history = Array.isArray(row.history) ? (row.history as Item[]) : [];

  const detailFields: DetailField[] = Object.entries(row)
    .filter(([k, v]) => v != null && v !== '' && !['files', 'id', 'revision', 'entries', 'history'].includes(k))
    .map(([k, v]): DetailField => ({
      label: fieldLabel(k),
      value: show(k, v),
      mono: MONO_KEYS.has(k),
      span: k === 'reason' || k === 'notes' ? 2 : 1,
    }));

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
      {proofError && (
        <div
          role="alert"
          className="bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] rounded-[12px] px-4 py-3 text-[13px] font-medium"
        >
          {proofError}
        </div>
      )}

      <AdminCard
        title={String(row.reference || row.name || row.id)}
        subtitle={`${headingLabel} · ${show('amount', row.amount)}`}
        icon={<Receipt className="w-4 h-4" />}
        badge={row.status != null ? <StatusBadge status={status} /> : undefined}
        actions={
          <div className="flex items-center gap-2 flex-wrap print:hidden">
            <GatewayBadge row={row} />
            {row.booking_status === 'cancelled' && (
              <StatusBadge status="cancelled" label={cancellationLabel(row.booking_cancelled_by)} />
            )}
            {canSettle && (
              <AdminButton
                variant="primary"
                size="sm"
                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                onClick={() => {
                  if (onOpenAction) onOpenAction('settle');
                  else onGo('finance', String(row.id), filters, 'settle');
                }}
              >
                Update payment status
              </AdminButton>
            )}
            <AdminButton
              variant="secondary"
              size="sm"
              icon={<Printer className="w-3.5 h-3.5" />}
              onClick={() => window.print()}
            >
              Print / save PDF
            </AdminButton>
          </div>
        }
      >
        <div className="flex flex-col gap-5">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-[10px] bg-blue-50 border border-blue-200 px-3.5 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-blue-700 block">
                {headingLabel}
              </span>
              <strong className="font-mono text-[19px] font-semibold text-[#0F172A] tabular-nums mt-0.5 block">
                {show('amount', row.amount)}
              </strong>
            </div>
            <div className="rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                Transaction Kind
              </span>
              <strong className="text-[14px] font-semibold text-[#0F172A] mt-1 block">
                {show('kind', row.kind)}
              </strong>
            </div>
            <div className="rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                Date
              </span>
              <strong className="font-mono text-[13.5px] font-semibold text-[#0F172A] tabular-nums mt-1 block">
                {formatShortDate(row.date || row.created_at)}
              </strong>
            </div>
            <div className="rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] block">
                Collector / Method
              </span>
              <strong className="text-[13.5px] font-semibold text-[#0F172A] mt-1 block truncate">
                {[row.collector ? human(String(row.collector)) : '', row.method ? String(row.method) : '']
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </strong>
            </div>
          </div>

          {/* Cross-Links */}
          <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-[#F1F5F9] print:hidden">
            {Boolean(row.booking_id) && can('bookings') ? (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<CalendarCheck className="w-3.5 h-3.5" />}
                onClick={() => onGo('bookings', String(row.booking_id))}
              >
                Booking
              </AdminButton>
            ) : null}
            {Boolean(row.listing_id) && (can('fleet') || can('vehicles')) ? (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<Truck className="w-3.5 h-3.5" />}
                onClick={() => onGo('fleet', String(row.listing_id))}
              >
                Vehicle
              </AdminButton>
            ) : null}
            {Boolean(row.owner_id) && can('owners') ? (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<Building2 className="w-3.5 h-3.5" />}
                onClick={() => onGo('owners', String(row.owner_id))}
              >
                Owner
              </AdminButton>
            ) : null}
            {Boolean(row.customer_id) && can('customers') ? (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<Users className="w-3.5 h-3.5" />}
                onClick={() => onGo('customers', String(row.customer_id))}
              >
                Customer
              </AdminButton>
            ) : null}
            {Boolean(row.enquiry_id) && can('enquiries') ? (
              <AdminButton
                variant="outline"
                size="sm"
                icon={<MessageSquare className="w-3.5 h-3.5" />}
                onClick={() => onGo('enquiries', String(row.enquiry_id))}
              >
                Original enquiry
              </AdminButton>
            ) : null}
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

          <AdminDetailGrid fields={detailFields} columns={3} />
        </div>
      </AdminCard>

      {files.length > 0 && (
        <AdminCard
          title="Payment Proofs & Receipts"
          subtitle={`${files.length} attached ${files.length === 1 ? 'document' : 'documents'}`}
          icon={<FileText className="w-4 h-4" />}
          className="print:hidden"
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
      )}

      {entries.length > 0 && (
        <AdminCard
          title="Linked Transactions"
          subtitle="Related adjustments, refunds, or settlement entries"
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
      )}

      {history.length > 0 && (
        <AdminCard
          title="Audit History"
          subtitle="Status updates and ledger changes"
          icon={<History className="w-4 h-4" />}
          padding="none"
        >
          <div className="divide-y divide-[#F1F5F9]">
            {history.map((item, idx) => (
              <div key={idx} className="px-4 sm:px-5 py-3 text-[13px] text-[#334155]">
                {show('history', item)}
              </div>
            ))}
          </div>
        </AdminCard>
      )}
    </div>
  );
}

export function FinanceView({
  data,
  row,
  path,
  filters,
  page,
  can,
  onFilter,
  onGo,
  onOpenAction,
  onSelect,
  onError,
  onPaymentRecorded,
}: FinanceViewProps) {
  if (row) {
    return (
      <FinanceDetailView
        row={row}
        filters={filters}
        can={can}
        onGo={onGo}
        onOpenAction={onOpenAction}
        onError={onError}
      />
    );
  }

  if (filters.financeView) {
    return <FinanceSections {...{ data, path, filters, page, can, onFilter, onGo, onSelect, onPaymentRecorded }} />;
  }
  const report = Boolean(filters.report);
  const city = filters.city ?? '';
  const cityOptions = data.choices.city ?? [];
  const activeTab = getActiveFinanceTab(filters);
  const activeTabLabel = FINANCE_TABS.find((t) => t.id === activeTab)?.label ?? 'Payment Records';
  const metricsByLabel = new Map((data.metrics || []).map((metric) => [metric.label, metric]));
  const reportMetrics = FINANCE_REPORT_METRICS.flatMap((label) => {
    const metric = metricsByLabel.get(label);
    return metric ? [metric] : [];
  });

  const columns: AdminColumn<Item>[] = [
    {
      key: 'reference',
      header: 'Reference & Kind',
      render: (r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
            {r.kind ? (
              <span className="text-[12px] font-medium text-[#334155] bg-[#F1F5F9] px-2 py-0.5 rounded-full">
                {human(String(r.kind))}
              </span>
            ) : null}
            {r.booking_status === 'cancelled' && (
              <StatusBadge status="cancelled" label={cancellationLabel(r.booking_cancelled_by)} />
            )}
          </div>
          {r.type ? (
            <p className="text-[11.5px] text-[#64748B] mt-1">{human(String(r.type))}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'party',
      header: 'Booking & Party',
      render: (r) => {
        const primary = [r.listing_title, r.customer, r.owner_name].filter(Boolean).map(String);
        const secondary = [
          r.payer ? `From: ${String(r.payer)}` : '',
          r.recipient ? `To: ${String(r.recipient)}` : '',
          r.city ? String(r.city) : '',
          r.collector ? `Collector: ${human(String(r.collector))}` : '',
        ].filter(Boolean);
        return (
          <div className="min-w-0 max-w-[280px]">
            <p className="text-[13px] font-medium text-[#0F172A] truncate">
              {primary.join(' · ') || 'Ledger entry'}
            </p>
            {r.booking_reference ? <p className="mt-0.5 break-words font-mono text-[11.5px] text-slate-600">{String(r.booking_reference)}</p> : null}
            {secondary.length > 0 && (
              <p className="text-[12px] text-[#64748B] truncate mt-0.5">{secondary.join(' · ')}</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'date',
      header: 'Date & Method',
      hideOnMobile: true,
      render: (r) => (
        <div className="min-w-0">
          <p className="font-mono text-[12.5px] text-[#0F172A] tabular-nums">
            {formatShortDate(r.date || r.created_at)}
          </p>
          {r.method || r.transaction ? (
            <p className="font-mono text-[11.5px] text-[#64748B] truncate mt-0.5">
              {[r.method, r.transaction].filter(Boolean).map(String).join(' · ')}
            </p>
          ) : null}
          <div className={r.gateway_status ? 'mt-1' : undefined}><GatewayBadge row={r} /></div>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (r) => (
        <span className="font-mono text-[13.5px] font-semibold text-[#0F172A] tabular-nums">
          {r.amount != null ? show('amount', r.amount) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status || r.action || 'posted'} />,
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <span className={`flex items-center gap-1.5 ${ADMIN_LABEL_CLASS}`}>
            <MapPin className="h-4 w-4 text-blue-700" aria-hidden="true" />
            Location
          </span>
          <AdminSelect ariaLabel="Location" className="w-52 max-w-full" value={city}
            options={[
              { id: '', label: 'All locations' },
              ...cityOptions,
            ]}
            onChange={(nextCity) => onFilter({ ...getFiltersForFinanceTab(activeTab), ledger: '1', city: nextCity, financeBy: filters.financeBy || '' })}
          />
        </div>
        <AdminSegmentedTabs
          items={FINANCE_TABS.slice(0, 1)}
          moreItems={FINANCE_TABS.slice(1)}
          moreLabel="More finance views"
          value={activeTab}
          ariaLabel="Payments and finance views"
          onChange={(tabId) => onFilter({ ...getFiltersForFinanceTab(tabId), ledger: '1', city })}
          rightSlot={<AdminButton size="sm" onClick={() => onFilter({ city, financeView: 'customer' })}>Back to finance</AdminButton>}
        />
      </div>
      {activeTab === 'records' && can('bookings') && can('recordFinance') && (
        <PaymentWorkspace key={city} filters={filters} onFilter={onFilter} onRecorded={onPaymentRecorded}
          onLedgerEntry={async (id) => {
            const { rows: [booking] } = await admin<ResponseData>('ops/bookings?id=' + encodeURIComponent(id));
            if (!booking) throw new Error('Booking is no longer available.');
            onGo('finance', undefined, filters, 'finance', booking);
          }} />
      )}
      {report && reportMetrics.length > 0 && (
        <AdminCard
          title="Financial Summary"
          icon={<BarChart3 className="w-4 h-4" />}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {reportMetrics.map((m) => {
              const isSelected = filters.metric === m.label;
              const isAlert = ALERT_FINANCE_METRICS.has(m.label) && m.total > 0 && !isSelected;
              const isHighlight = HIGHLIGHT_FINANCE_METRICS.has(m.label) && !isSelected;
              return (
                <button
                  key={m.label}
                  type="button"
                  data-clean=""
                  onClick={() => onFilter({ ...filters, metric: m.label, page: '0' })}
                  className={`text-left rounded-[10px] px-3.5 py-3 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/35 ${
                    isSelected
                      ? 'bg-blue-700 text-white border-blue-700 hover:bg-blue-800 shadow-[0_1px_2px_rgba(29,78,216,0.24)]'
                      : isAlert
                        ? 'bg-[#FFFBEB] text-[#0F172A] border-[#FDE68A] hover:border-[#F59E0B]'
                        : isHighlight
                          ? 'bg-blue-50 text-[#0F172A] border-blue-200 hover:border-blue-600'
                          : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:bg-white hover:border-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`block text-[12px] font-medium ${
                      isSelected ? 'text-blue-100' : isAlert ? 'text-[#B45309]' : 'text-[#64748B]'
                    }`}
                  >
                    {m.label}
                  </span>
                  <strong
                    className={`block font-mono text-[20px] font-semibold mt-1 tabular-nums ${
                      isSelected
                        ? 'text-white'
                        : isAlert
                          ? 'text-[#92400E]'
                          : isHighlight && m.total > 0
                            ? 'text-blue-700'
                            : 'text-[#0F172A]'
                    }`}
                  >
                    {formatMetricValue(m)}
                  </strong>
                </button>
              );
            })}
          </div>
        </AdminCard>
      )}

      <AdminCard
        title={filters.metric || activeTabLabel}
        icon={<Receipt className="w-4 h-4" />}
        badge={
          <span className={`font-mono text-[12px] font-medium text-blue-700 bg-blue-50 px-2.5 py-0.5 ${ADMIN_RADII.tag} border border-blue-200 tabular-nums`}>
            {data.count} {data.count === 1 ? 'record' : 'records'}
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
        <FinanceLedgerFilters key={path} filters={filters} onFilter={onFilter} />
        <AdminDataTable
          columns={columns}
          rows={data.rows}
          rowKey={(r) => String(r.id)}
          onRowClick={onSelect}
          ariaLabel="Payments and finance ledger"
          emptyState={{
            icon: <Wallet className="w-5 h-5" />,
            title: report && !filters.metric ? 'Select a metric to see matching records' : 'No matching records',
            description:
              report && !filters.metric
                ? 'Choose any metric card in Financial Summary above to view its underlying entries.'
                : 'Change the location or clear the search and filters to see more records.',
          }}
          mobileRender={(r) => {
            const primary = [r.listing_title, r.customer, r.owner_name].filter(Boolean).map(String);
            return (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
                    {r.kind ? (
                      <span className="text-[11.5px] font-medium text-[#334155] bg-[#F1F5F9] px-2 py-0.5 rounded-full">
                        {human(String(r.kind))}
                      </span>
                    ) : null}
                  </div>
                  <StatusBadge status={r.status || r.action || 'posted'} />
                </div>
                {r.booking_status === 'cancelled' && (
                  <div><StatusBadge status="cancelled" label={cancellationLabel(r.booking_cancelled_by)} /></div>
                )}

                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                    {primary.join(' · ') || 'Ledger entry'}
                  </p>
                  <span className="font-mono text-[14px] font-semibold text-[#0F172A] tabular-nums shrink-0">
                    {r.amount != null ? show('amount', r.amount) : '—'}
                  </span>
                </div>

                {Boolean(r.booking_reference || r.gateway_status) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    {r.booking_reference ? <span className="font-mono">{String(r.booking_reference)}</span> : null}
                    <GatewayBadge row={r} />
                    {r.gateway_status && r.transaction ? <span className="break-all font-mono">{String(r.transaction)}</span> : null}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[11.5px] text-[#64748B] tabular-nums">
                    {formatShortDate(r.date || r.created_at)}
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
