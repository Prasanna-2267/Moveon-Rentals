import { useState } from 'react';
import { CheckCircle2, Download, Receipt, Wallet } from 'lucide-react';
import { admin, money } from '../../../services/admin';
import { downloadExcel } from '../../../services/excel';
import type { Item, ResponseData } from '../../../services/operations';
import { AdminPagination } from '../AdminPagination';
import { AdminSearchToolbar } from '../AdminSearchToolbar';
import { AdminSelect } from '../AdminSelect';
import { formatShortDate, formatStatusLabel } from '../adminUi';
import { StatusBadge } from '../StatusBadge';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import { AdminDataTable, type AdminColumn } from '../ui/AdminDataTable';
import { AdminSegmentedTabs } from '../ui/AdminSegmentedTabs';
import { FinanceLedgerFilters } from './FinanceLedgerFilters';
import { OwnerPayoutDialog } from './OwnerPayoutDialog';
import type { FinanceViewProps } from './FinanceView';

const tabs = [
  { id: 'customer', label: 'Customer payments', icon: <Receipt size={15} /> },
  { id: 'owner-pending', label: 'Pending owner payouts', icon: <Wallet size={15} /> },
  { id: 'owner-paid', label: 'Paid owner payouts', icon: <CheckCircle2 size={15} /> },
];

function paymentStatus(row: Item, pending: boolean, customer: boolean) {
  if (pending) return <StatusBadge status={row.ready ? 'pending' : 'on_hold'} label={row.ready ? 'Ready to pay' : 'On hold'} />;
  if (customer) return <StatusBadge status={row.gateway_status === 'needs_review' ? 'on_hold' : 'received'}
    label={row.gateway_status === 'needs_review' ? 'Needs review' : 'Verified'} />;
  return <StatusBadge status="paid" />;
}

function words(value: unknown) {
  return value == null || value === '' ? '\u2014' : String(value);
}

export function FinanceSections({ data, filters, path, page, can, onFilter, onGo, onSelect, onPaymentRecorded }: FinanceViewProps) {
  const active = tabs.find(({ id }) => id === filters.financeView) ?? tabs[0];
  const pending = active.id === 'owner-pending';
  const customer = active.id === 'customer';
  const city = filters.city ?? '';
  const total = data.financeTotal ?? 0;
  const [payout, setPayout] = useState<Item>();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  async function download() {
    setExporting(true);
    setExportError('');
    try {
      const params = new URLSearchParams(path.split('?')[1]);
      params.delete('page');
      params.set('export', 'xlsx');
      const { rows } = await admin<ResponseData>('ops/finance?' + params);
      const header = ['Reference', 'Booking', customer ? 'Customer' : 'Truck owner', 'Vehicle', 'Location', 'Date',
        'Type', 'Method', 'Transfer reference', 'Amount (INR)', 'Status'];
      downloadExcel('moveon-' + active.id, [header, ...rows.map((row) => [
        words(row.reference || row.booking_reference), words(row.booking_reference), words(customer ? row.customer : row.owner_name),
        words(row.listing_title), words(row.city), words(row.date), formatStatusLabel(row.kind || row.payout_kind),
        words(row.method), words(row.transaction), Number(row.amount || 0) / 100,
        pending ? (row.ready ? 'Ready to pay' : 'On hold') : customer
          ? (row.gateway_status === 'needs_review' ? 'Needs review' : 'Verified') : 'Paid',
      ])]);
    } catch (failure) {
      setExportError(failure instanceof Error ? failure.message : 'Unable to download the report.');
    } finally {
      setExporting(false);
    }
  }

  function open(row: Item) {
    if (!pending) onSelect(row);
    else if (can('bookings')) onGo('bookings', row.id);
  }

  function actions(row: Item) {
    return <div className="flex flex-wrap justify-end gap-1.5">
      {pending && can('recordFinance') && (
        <AdminButton variant="primary" size="xs" disabled={row.ready !== true}
          onClick={(event) => { event.stopPropagation(); setPayout(row); }}>Mark completed</AdminButton>
      )}
      {(!pending || can('bookings')) && (
        <AdminButton size="xs" variant="outline" onClick={(event) => { event.stopPropagation(); open(row); }}>
          {pending ? 'Booking' : 'Open'}
        </AdminButton>
      )}
    </div>;
  }

  const identity = (row: Item) => <div className="min-w-0 break-words">
    <p className="font-semibold text-slate-900">{words(customer ? row.customer : row.owner_name)}</p>
    <p className="mt-0.5 text-xs text-slate-600">{words(row.listing_title)}</p>
    <p className="mt-1 break-all font-mono text-xs text-slate-600">{words(row.booking_reference)}</p>
  </div>;
  const details = (row: Item) => <div className="min-w-0 break-words">
    <p>{formatShortDate(row.date || row.created_at)}</p>
    <p className="mt-0.5 text-xs text-slate-600">{pending ? formatStatusLabel(row.payout_kind)
      : [customer ? 'Razorpay' : row.method, formatStatusLabel(row.kind)].filter(Boolean).join(' \u00b7 ')}</p>
    {row.transaction ? <p className="mt-1 break-all font-mono text-xs text-slate-600">{String(row.transaction)}</p> : null}
    {pending && row.blocked ? <p className="mt-1 text-xs text-slate-600">{String(row.blocked)}</p> : null}
  </div>;
  const columns: AdminColumn<Item>[] = [
    { key: 'party', header: customer ? 'Customer & booking' : 'Truck owner & booking', headerClassName: 'w-[30%]', render: identity },
    { key: 'details', header: pending ? 'Payout details' : 'Transaction details', headerClassName: 'w-[27%]', render: details },
    { key: 'amount', header: pending ? 'Outstanding' : 'Amount', headerClassName: 'w-[18%]', render: (row) => <div>
      <strong className="tabular-nums text-slate-900">{money(Number(row.amount || 0))}</strong>
      <div className="mt-1">{paymentStatus(row, pending, customer)}</div>
    </div> },
    { key: 'action', header: <span className="sr-only">Actions</span>, headerClassName: 'w-[25%]', render: actions },
  ];

  return <div className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-700">
        Location
        <AdminSelect ariaLabel="Finance location" value={city} className="w-52 max-w-full"
          options={[{ id: '', label: 'All locations' }, ...(data.choices.city ?? [])]}
          onChange={(next) => onFilter({ ...filters, city: next, page: '0' })} />
      </label>
      <div className="flex flex-wrap gap-2">
        {can('recordFinance') && can('bookings') && <AdminButton size="sm" onClick={() => onFilter({ city, ledger: '1' })}>Ledger tools</AdminButton>}
        {can('export') && <AdminButton size="sm" variant="outline" loading={exporting} onClick={() => void download()}
          icon={<Download size={15} />}>Download as Excel</AdminButton>}
      </div>
    </div>
    <AdminSegmentedTabs ariaLabel="Payments and finance views" items={tabs} value={active.id}
      onChange={(id) => onFilter({ city, financeView: id })} />
    {exportError && <p role="alert" className="text-sm text-rose-700">{exportError}</p>}
    <AdminCard title={active.label} padding="none" icon={active.icon}
      badge={<div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">{data.count} {data.count === 1 ? 'record' : 'records'}</span>
        <strong className="rounded-lg bg-blue-50 px-2.5 py-1 tabular-nums text-blue-800">{money(total)} {pending ? 'outstanding' : 'total'}</strong>
      </div>}
      footer={<AdminPagination page={page} count={data.count} onPageChange={(next) => onFilter({ ...filters, page: String(next) })} />}>
      {pending
        ? <div className="border-b border-slate-200 px-4 py-3"><AdminSearchToolbar label="pending owner payouts" filters={filters} onFilter={onFilter}
          placeholder="Truck owner, vehicle or booking" /></div>
        : <FinanceLedgerFilters key={path} filters={filters} onFilter={onFilter} kinds={customer ? ['balance', 'deposit', 'advance'] : ['payout', 'cancellation_settlement']} />}
      <AdminDataTable ariaLabel={active.label} className="[&_table]:table-fixed [&_th]:whitespace-normal" rows={data.rows} rowKey={(row) => row.id}
        columns={columns} emptyState={{ title: pending ? 'No pending owner payouts' : customer ? 'No verified customer payments' : 'No completed payouts' }}
        mobileRender={(row) => <div className="grid gap-3">
          <div className="flex justify-between gap-3">{identity(row)}<div className="shrink-0 text-right">
            <strong className="block tabular-nums">{money(Number(row.amount || 0))}</strong>{paymentStatus(row, pending, customer)}
          </div></div>
          {details(row)}{actions(row)}
        </div>} />
    </AdminCard>
    {payout && <OwnerPayoutDialog row={payout} onClose={() => setPayout(undefined)} onRecorded={(reference) => {
      setPayout(undefined);
      onPaymentRecorded(reference);
    }} />}
  </div>;
}
