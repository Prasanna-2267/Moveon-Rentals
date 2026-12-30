import { exportAdminExcel } from '../services/adminExcel';
import { refreshDirectory } from '../services/directory';
import { useLocationContext } from '../context/locationContextStore';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  History,
  Plus,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { canProceedToBook, today } from '../../../shared/enquiries';
import { admin, AdminRequestError, createCommandKeys, human } from '../services/admin';
import { cancellationLabel } from '../services/bookingCancellation';
import {
  fieldLabel,
  show,
  type Filters,
  type Item,
  type ResponseData,
} from '../services/operations';
import { AdminRequests } from './AdminRequests';
import { AvailabilityCalendar } from './AvailabilityCalendar';
import { EnquiryDetailGroups } from './admin/EnquiryDetailGroups';
import { AdminBreadcrumbs } from './admin/ui/AdminBreadcrumbs';
import { OperationForm } from './OperationForm';
import { VehicleEditor } from './VehicleEditor';
import { AdminDashboardView } from './admin/AdminDashboardView';
import { AdminPagination } from './admin/AdminPagination';
import { BookingsView, BookingFinancialSummary } from './admin/BookingsView';
import { BookingDetailGroups } from './admin/BookingDetailGroups';
import { EnquiriesView } from './admin/EnquiriesView';
import { FilterToolbar } from './admin/FilterToolbar';
import { StatusBadge } from './admin/StatusBadge';
import { VehicleListingsView } from './admin/VehicleListingsView';
import { formatShortDate } from './admin/adminUi';
import { AdminHeaderActions } from './admin/layout/AdminShell';
import { AdminButton } from './admin/ui/AdminButton';
import { AdminCard } from './admin/ui/AdminCard';
import { AdminDataTable, type AdminColumn } from './admin/ui/AdminDataTable';
import { AdminDetailGrid, type DetailField } from './admin/ui/AdminDetailGrid';
import { AdminFactList } from './admin/ui/AdminFactList';
import { AdminRecordPanel, AdminRecordTabs } from './admin/ui/AdminRecordTabs';
import { readAdminFacts } from './admin/adminFacts';
import { ADMIN_MONO_TAG_CLASS, adminButtonClass } from './admin/ui/tokens';
import { ConfigurationView, type ConfigurationSection } from './admin/views/ConfigurationView';
import { ContentView } from './admin/views/ContentView';
import { CustomersView } from './admin/views/CustomersView';
import { FinanceView } from './admin/views/FinanceView';
import { NotificationsView } from './admin/views/NotificationsView';
import { OwnersView } from './admin/views/OwnersView';
import { Wizard } from './listing/Wizard';
import { prefill, type Answers } from './listing/model';

const filters: Filters = {
  dashboard: 'city from to',
  fleet: 'city category owner_id status maxPrice',
  drafts: 'city category status',
  calendar: 'listing_id view window city category owner_id',
  activity: 'admin record action from to',
};

const actions: Filters = {
  bookings: 'create',
  owners: 'add',
  customers: 'add',
  calendar: 'block',
  options: 'add',
  locations: 'add',
  staff: 'add',
  drafts: 'add',
  settings: 'add',
  content: 'add',
};

const MONO_DETAIL_KEYS = new Set([
  'reference',
  'phone',
  'mobile',
  'whatsapp',
  'start',
  'end',
  'date',
  'dueDate',
  'refundDue',
  'rent',
  'deposit',
  'advance',
  'balance',
  'paid',
  'commission',
  'payable',
  'payout',
  'held',
  'tax',
  'fee',
  'ownerFee',
  'ownerReceivable',
  'amount',
  'created_at',
  'updated_at',
]);

const WIDE_DETAIL_KEYS = new Set(['notes', 'note', 'terms', 'reason', 'description', 'summary']);

function isConfigurationSection(s: string): s is ConfigurationSection {
  return ['options', 'locations', 'staff', 'settings', 'activity'].includes(s);
}

type Location = { section: string; filters: Filters; id?: string; action?: string; seed?: Partial<Item>; label?: string };

function queryFor({ section, filters: f, id }: Location) {
  const next: Filters = id ? { id } : section === 'options' ? {} : { ...f };
  if (section === 'calendar' && !id) {
    next.window ||= today();
    const day = new Date(next.window);
    if (next.view === 'month') {
      day.setUTCDate(1);
      next.window = day.toISOString().slice(0, 10);
      day.setUTCMonth(day.getUTCMonth() + 1, 0);
    } else if (next.view !== 'day') day.setUTCDate(day.getUTCDate() + 6);
    next.until = day.toISOString().slice(0, 10);
  }
  return 'ops/' + section + '?' + new URLSearchParams(next);
}

export function Operations({
  initial,
  access,
  view,
  locationScope,
  initialFilters,
  onFiltersChange,
  onJump,
  onNoticeRead,
  onEnquiryChanged,
  onVehicleDetailChange,
}: {
  initial: string;
  access: string[];
  view: string;
  locationScope?: string;
  initialFilters?: Filters;
  onFiltersChange?: (f: Filters) => void;
  onJump?: (section: string, filters: Filters) => void;
  onNoticeRead?: () => void;
  onEnquiryChanged?: () => void;
  onVehicleDetailChange?: (opened: boolean) => void;
}) {
  const [stack, setStack] = useState<Location[]>([
    {
      section: initial,
      filters:
        initial === 'fleet' && view !== 'fleet'
          ? {
              ...(initialFilters || {}),
              ...(view === 'featured'
                ? { featured: 'yes' }
                : view === 'submitted'
                  ? { status: 'submitted,under_review' }
                  : { status: view }),
            }
          : initialFilters || {},
    },
  ]);
  const here = stack[stack.length - 1];
  const { section, filters: f, id, action, seed } = here;
  const { serviceCities } = useLocationContext();
  const hasFinanceSections = section === 'finance' && !id && !action && !f.ledger && !f.report && !f.group
    && !f.booking_id && (Boolean(f.financeView) || !f.kind);
  const financeFilters = section === 'finance' ? {
    ...f,
    ...(f.city && !serviceCities.some((city) => city.name === f.city) ? { city: '' } : {}),
    ...(hasFinanceSections ? { financeView: f.financeView || 'customer' } : {}),
  } : f;
  const vehicleDetail = stack.some((item) => item.section === 'fleet' && Boolean(item.id));
  useEffect(() => {
    onVehicleDetailChange?.(vehicleDetail);
  }, [onVehicleDetailChange, vehicleDetail]);
  const [data, setData] = useState<ResponseData>();
  const [message, setMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [duplicating, setDuplicating] = useState(false);
  const [savingDirect, setSavingDirect] = useState('');
  const [optionPage, setOptionPage] = useState(0);
  const directLock = useRef(false);
  const [directKey] = useState(createCommandKeys);
  const duplicateRequest = useRef<{ id: string; key: string; pending: boolean } | undefined>(undefined);
  const [version, reload] = useState(0);
  const isLocationScoped = locationScope !== undefined && stack.length === 1 && !id && !action;
  const path = queryFor(isLocationScoped ? { ...here, filters: { ...f, city: locationScope } } : { ...here, filters: financeFilters });
  const visibleFilterKeys = (filters[section]?.split(' ') || []).filter((key) => !isLocationScoped || key !== 'city');
  const params = new URLSearchParams(path.split('?')[1]);

  useEffect(() => {
    let live = true;
    admin<ResponseData>(path)
      .then((d) => {
        if (live) setData(d);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [path, version]);

  const waitingForPayment = section === 'bookings' && Boolean(id && data?.rows[0]?.paymentHoldUntil);
  const viewingPayments = section === 'finance' && !id;
  useEffect(() => {
    if (action || (id && !waitingForPayment) || !['enquiries', 'customers', 'bookings', 'calendar', 'notifications', 'finance'].includes(section)) return;
    const refresh = () => { if (document.visibilityState !== 'hidden') reload((n) => n + 1); };
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, waitingForPayment || viewingPayments ? 15000 : 60000);
    return () => {
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, [action, id, section, waitingForPayment, viewingPayments]);

  function navigate(next: Location[]) {
    setMessage('');
    setError('');
    setData(undefined);
    if (next.length === 1 && !next[0].id && !next[0].action) onFiltersChange?.(next[0].filters);
    setStack(next);
    reload((n) => n + 1);
  }

  const back = () => navigate(stack.slice(0, -1));
  const go = (nextSection: string, nextId?: string, nextFilters: Filters = {}, nextAction?: string, nextSeed?: Partial<Item>) =>
    navigate([
      ...stack.slice(0, -1),
      { ...here, label: id && row ? String(row.reference || row.name || row.id) : here.label },
      { section: nextSection, id: nextId, filters: nextFilters, action: nextAction, seed: nextSeed },
    ]);
  const filter = (fields: Filters) => navigate([...stack.slice(0, -1), { section, filters: fields }]);
  const open = (a: string) => go(section, id, f, a);
  const can = (k: string) => access.includes(k);
  const row = id ? data?.rows[0] : section === 'settings' && !action ? data?.rows[0] : undefined;
  const page = Number(f.page || 0);
  const fail = (e: Error) => setError(e.message);

  async function save(b: Record<string, unknown>, refreshInPlace = false) {
    let result;
    try {
      result = await admin<{ id: string; code?: string }>('ops/' + section, b);
    } catch (error) {
      if (error instanceof AdminRequestError && error.status === 409 && section === 'bookings' &&
        action === 'confirm' && ['rate', 'revision'].includes(error.fields?.conflict || '')) {
        const latest = await admin<ResponseData>(path);
        setData(latest);
        const latestStatus = String(latest.rows[0]?.status);
        const canRetry = ['pending', 'draft', 'awaiting_confirmation'].includes(latestStatus);
        const message = canRetry
          ? 'Booking refreshed. Review the dates, current rate and payment terms before confirming again.'
          : 'This booking changed and is no longer awaiting confirmation.';
        if (error.fields?.conflict === 'revision') setError(message);
        throw new Error(message);
      }
      const bookingId = error instanceof AdminRequestError && b.enquiry_id && error.fields?.bookingId;
      if (typeof bookingId !== 'string') throw error;
      navigate([...stack.slice(0, -1), { section: 'bookings', id: bookingId, filters: {} }]);
      setMessage('This enquiry already has a booking.');
      return;
    }
    if (section === 'locations' || section === 'options') refreshDirectory();
    if (section === 'enquiries' || b.enquiry_id) onEnquiryChanged?.();
    if (section === 'bookings' && b.action === 'create')
      navigate([...stack.slice(0, -1), { section, id: result.id, filters: {} }]);
    else if (section === 'drafts' && b.action === 'duplicate')
      navigate([...stack.slice(0, -1), { section, id: result.id, filters: {} }]);
    else if (action) back();
    else if (refreshInPlace) reload((version) => version + 1);
    else navigate(stack);
    setMessage(result.code ? 'Copy this local login code now. It is shown once. ' + result.code
      : section === 'bookings' && b.action === 'agreement' ? 'Agreement uploaded'
        : b.action === 'handover' ? 'Truck handed over'
          : b.action === 'return' ? 'Truck returned' : 'Saved');
  }

  async function saveDirect(body: Record<string, unknown>, pendingLabel: string) {
    if (directLock.current) return;
    directLock.current = true;
    setSavingDirect(pendingLabel);
    setError('');
    try {
      await save({ ...body, key: directKey(section, body) });
    } catch (error) {
      if (body.action === 'handover' && error instanceof AdminRequestError && error.status === 409
        && error.message.startsWith('Pending agreement or payment.')) {
        if (window.confirm('An agreement or payment is pending. Mark the truck as handed over now?')) {
          const confirmed = { ...body, confirm: true };
          try { await save({ ...confirmed, key: directKey(section, confirmed) }); }
          catch (failure) { fail(failure as Error); }
        }
      } else fail(error as Error);
    } finally {
      directLock.current = false;
      setSavingDirect('');
    }
  }

  async function duplicateDraft(r: Item) {
    if (duplicateRequest.current?.pending) return;
    const key = duplicateRequest.current?.id === r.id ? duplicateRequest.current.key : crypto.randomUUID();
    duplicateRequest.current = { id: r.id, key, pending: true };
    setDuplicating(true);
    setError('');
    try {
      await save({ key, action: 'duplicate', id: r.id, revision: r.revision });
      duplicateRequest.current = undefined;
    } catch (error) {
      duplicateRequest.current = { id: r.id, key, pending: false };
      fail(error as Error);
    } finally {
      setDuplicating(false);
    }
  }

  function link(targetSection: string, label: string, key?: unknown, fields: Filters = {}) {
    return can(targetSection) || (['fleet', 'drafts'].includes(targetSection) && can('vehicles')) ? (
      <AdminButton
        variant="outline"
        size="sm"
        onClick={() => go(targetSection, key ? String(key) : undefined, fields)}
      >
        {label}
      </AdminButton>
    ) : null;
  }

  function renderLegacyDetail(r: Item) {
    const status = String(r.status || 'active');
    const contact = section === 'enquiries';
    const booking = section === 'bookings';
    const checkout = booking && r.razorpayCheckout && typeof r.razorpayCheckout === 'object'
      ? r.razorpayCheckout as { status: string; url?: string; expiresAt?: string; paymentId?: string; extensionEnd?: string; extensionAmount?: number } : null;
    const closed = ['completed', 'cancelled'].includes(status);

    if (section === 'fleet' && can('owners')) {
      const fleetLinks = (
        <>
          <AdminButton variant="secondary" size="sm" onClick={() => open('update')}>
            Featured order
          </AdminButton>
          {status === 'published' && can('calendar') && (
            <AdminButton
              variant="secondary"
              size="sm"
              onClick={() => go('calendar', undefined, {}, 'block', { listing_id: r.id, kind: 'owner' })}
            >
              Mark unavailable
            </AdminButton>
          )}
          {r.owner_id ? link('owners', 'Owner', r.owner_id) : null}
          {(['bookings', 'enquiries', 'finance'] as const).map((s) => (
            <Fragment key={s}>{link(s, human(s), null, { listing_id: r.id })}</Fragment>
          ))}
          {link('calendar', 'Check availability', null, {
            window: String(r.start || today()),
            view: 'month',
            listing_id: r.id,
          })}
          {link('activity', 'Activity history', null, { record: r.id })}
        </>
      );

      return <AdminRequests initialId={r.id} access={access} fleetLinks={fleetLinks} />;
    }

    const detailFields: DetailField[] = Object.entries(r)
      .filter(
        ([k, v]) =>
          v != null && v !== '' && !['files', 'id', 'revision', 'entries', 'history', 'registration_seed', 'registration_periods', 'submission_version', 'enquiryRate', 'confirmation_rate', 'advanceAgreed', 'razorpayAvailable', 'razorpayCheckout', 'paymentHoldUntil', 'logisticsBufferDays'].includes(k),
      )
      .map(([k, v]): DetailField => ({
        label: fieldLabel(k),
        value: show(k, v),
        mono: MONO_DETAIL_KEYS.has(k),
        span: WIDE_DETAIL_KEYS.has(k) ? 2 : 1,
      }));

    const entries = Array.isArray(r.entries) ? (r.entries as Item[]) : [];
    const history = Array.isArray(r.history) ? (r.history as Item[]) : [];

    const historyContent = history.length > 0 ? (
      <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
        <h4 className="text-[13px] font-semibold text-[#0F172A] mb-2.5 flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
          <span>History</span>
        </h4>
        <div className="divide-y divide-[#F1F5F9] rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC]">
          {history.map((h, i) => (
            <div key={i} className="px-3.5 py-2.5 text-[12.5px] text-[#334155]">
              {contact ? (
                <>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {h.status != null && <StatusBadge status={h.status} />}
                    <p className="break-words text-xs text-slate-600">
                      {[formatShortDate(h.created_at), h.admin_id].filter(Boolean).map(String).join(' · ')}
                    </p>
                  </div>
                  {h.note ? <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{String(h.note)}</p> : null}
                </>
              ) : show('history', h)}
            </div>
          ))}
        </div>
      </div>
    ) : null;

    const paymentLink = checkout && (
      <AdminCard title={checkout.extensionEnd ? 'Razorpay extension payment' : 'Razorpay payment'} padding="sm">
        {checkout.extensionEnd && <p className="mb-2 text-sm text-slate-700">
          Extend through {formatShortDate(checkout.extensionEnd)} · {show('amount', checkout.extensionAmount)}
        </p>}
        {checkout.status === 'pending' && (
          <label className="block text-sm text-slate-700 print:hidden">
            Share this payment link with the customer
            <input className="mt-2 w-full rounded-md border border-slate-200 px-3 py-2" readOnly value={checkout.url ?? ''}
              onFocus={(event) => event.currentTarget.select()} />
          </label>
        )}
        <p className="mt-2 text-sm text-slate-700">
          {checkout.status === 'needs_review' ? 'Payment received. Review this transaction in Razorpay before confirming or issuing another link.'
            : checkout.status === 'paid' ? (status === 'cancelled' ? 'Payment received before cancellation. Check the refund balance.'
              : checkout.extensionEnd ? 'Payment received and extension confirmed.' : 'Payment received and booking confirmed.')
              : checkout.status === 'pending' ? 'Awaiting payment. The rental and delivery dates are held while the link is active.'
                : 'Payment link ' + checkout.status + '.'}
        </p>
        {checkout.paymentId && <p className="mt-1 text-xs text-slate-600">Razorpay payment ID {checkout.paymentId}</p>}
      </AdminCard>
    );

    const financeEntries = entries.length > 0 && (
      <div className="grid gap-2">
        {entries.map((entry) => (
          <button key={entry.id} type="button" data-clean="" onClick={() => go('finance', entry.id)}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-[13px] text-slate-900 hover:border-blue-200 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
            <span className="font-mono text-xs">{String(entry.reference)} · {show('kind', entry.kind)} · {show('amount', entry.amount)}</span>
            <StatusBadge status={entry.status} />
          </button>
        ))}
      </div>
    );

    function viewFile(id: string) {
      const tab = window.open('about:blank', '_blank');
      if (!tab) return fail(new Error('Allow pop-ups to open the document.'));
      tab.opener = null;
      void admin<{ url: string }>('ops/proof', { id })
        .then((result) => { if (!tab.closed) tab.location.replace(new URL(result.url, window.location.origin).href); })
        .catch((error: Error) => { tab.close(); fail(error); });
    }

    const agreement = booking ? r.files?.find((file) => file.purpose === 'agreement') : undefined;
    const files = r.files?.filter((file) => file.id !== agreement?.id).map((file) => (
      <AdminButton key={file.id} variant="secondary" size="sm" iconRight={<ExternalLink className="size-3.5" />}
        onClick={() => viewFile(file.id)}>
        View {file.purpose}
      </AdminButton>
    ));

    if (booking) {
      const primary = status === 'active' ? 'return' : status === 'confirmed' ? 'handover'
        : ['pending', 'draft', 'awaiting_confirmation'].includes(status) ? 'confirm' : '';
      const recordTabs = [
        { id: 'summary', label: 'Overview' },
        { id: 'details', label: 'Booking details' },
        ...(can('finance') ? [{ id: 'finance', label: 'Payments & finance' }] : []),
        { id: 'activity', label: 'Activity & files' },
      ];
      return (
        <AdminCard title={<span className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{String(r.reference || r.id)}</span>
          <StatusBadge status={status} label={status === 'cancelled' ? cancellationLabel(r.cancelledBy) : undefined} />
        </span>}
          subtitle={[r.listing_title || r.title, r.customer || r.name, r.city].filter(Boolean).join(' · ') || undefined}
          icon={<Calendar className="size-4" />} padding="none">
          <div role="group" aria-label="Booking actions" className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 print:hidden">
            {primary === 'confirm' && <AdminButton variant="primary" size="sm" onClick={() => open(primary)}>Confirm</AdminButton>}
            {(primary === 'handover' || primary === 'return') && (
              <AdminButton variant="primary" size="sm" loading={savingDirect === primary}
                onClick={() => void saveDirect({ action: primary, id: r.id, revision: r.revision,
                  notes: primary === 'handover' ? 'Truck handed over.' : 'Truck returned.' }, primary)}>
                {primary === 'handover' ? 'Handover' : 'Truck returned'}
              </AdminButton>
            )}
            {['confirmed', 'active'].includes(status) && can('finance') && can('recordFinance') && (
              <AdminButton size="sm" disabled={checkout?.status === 'pending'} onClick={() => open('extend')}>Extend rental</AdminButton>
            )}
            {status === 'draft' && (
              <AdminButton size="sm" loading={savingDirect === 'await_confirmation'} onClick={() => void saveDirect({
                action: 'await_confirmation', id, revision: r.revision,
              }, 'await_confirmation')}>Await confirmation</AdminButton>
            )}
            {!closed && can('documents') && (
              <AdminButton size="sm" onClick={() => open('agreement')}>
                {agreement ? 'Replace agreement' : 'Upload agreement'}
              </AdminButton>
            )}
            {agreement && (
              <AdminButton size="sm" variant="outline" iconRight={<ExternalLink className="size-3.5" />}
                onClick={() => viewFile(agreement.id)}>View agreement</AdminButton>
            )}
            {!closed && status !== 'active' && (
              <AdminButton variant="danger" size="sm" onClick={() => open('cancel')}>Cancel booking</AdminButton>
            )}
            {checkout?.url && checkout.status === 'pending' && (
              <a href={checkout.url} target="_blank" rel="noreferrer" className={adminButtonClass('outline', 'sm')}>
                Open payment link
              </a>
            )}
          </div>
          <AdminRecordTabs key={r.id} label="Booking sections" tabs={recordTabs} printAll>
            <AdminRecordPanel id="summary">
              <div className="grid gap-4 px-4 pb-4 sm:px-5">
                <div className="flex flex-wrap gap-2 print:hidden">
                  {r.listing_id ? link('fleet', 'Vehicle', r.listing_id) : null}
                  {r.owner_id ? link('owners', 'Owner', r.owner_id) : null}
                  {r.customer_id ? link('customers', 'Customer', r.customer_id) : null}
                  {r.enquiry_id ? link('enquiries', 'Original enquiry', r.enquiry_id) : null}
                  {link('calendar', 'Check availability', null, {
                    window: String(r.start || today()), view: 'month', listing_id: String(r.listing_id || ''),
                  })}
                  <AdminButton size="sm" icon={<Printer className="size-3.5" />} onClick={() => window.print()}>
                    Print / save PDF
                  </AdminButton>
                </div>
                <BookingFinancialSummary row={r} canFinance={can('finance')} />
              </div>
            </AdminRecordPanel>
            <AdminRecordPanel id="details">
              <BookingDetailGroups row={r} canEdit={can('bookings')} canFinance={can('finance')}
                canEditPayments={can('finance') && can('recordFinance')} onSave={(command) => save(command, true)} />
            </AdminRecordPanel>
            {can('finance') && <AdminRecordPanel id="finance">
              <div className="grid gap-4 px-4 pb-4 sm:px-5">
                {paymentLink}
                <AdminCard title="Linked finance entries" padding="sm">
                  {financeEntries || <p className="text-sm text-slate-600">No transactions recorded.</p>}
                </AdminCard>
              </div>
            </AdminRecordPanel>}
            <AdminRecordPanel id="activity">
              <div className="grid gap-3 px-4 pb-4 sm:px-5">
                <div className="flex flex-wrap gap-2 print:hidden">
                  {link('activity', 'Activity history', null, { record: r.id })}
                  {files}
                </div>
                {historyContent}
              </div>
            </AdminRecordPanel>
          </AdminRecordTabs>
        </AdminCard>
      );
    }

    return (
      <div className="mvm-admin-clean flex flex-col gap-5">

        <AdminCard
          title={
            <span className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-[15px]">{String(r.reference || r.name || r.id)}</span>
              {r.status != null && <StatusBadge status={status} />}
            </span>
          }
          subtitle={
            [r.listing_title || r.title, r.customer || r.full_name || r.name, r.city]
              .filter(Boolean)
              .map(String)
              .join(' · ') || undefined
          }
          padding="md"
        >
          {contact ? (
            <EnquiryDetailGroups
              key={r.id}
              row={r}
              choices={data?.choices}
              onSave={save}
              history={historyContent}
              canViewCalendar={can('calendar')}
              vehicleLink={r.listing_id || r.listing ? link('fleet', 'Open vehicle listing', r.listing_id || r.listing) : null}
              activityActions={status !== 'converted' ? (
                <div className="flex flex-wrap gap-2 print:hidden">
                  <AdminButton variant="secondary" size="sm" onClick={() => open('update')}>
                    Follow up / assign
                  </AdminButton>
                  {can('bookings') && canProceedToBook(r.source, status) && (
                    <AdminButton variant="primary" size="sm" onClick={() => go('bookings', undefined, {}, 'convert', r)}>
                      Proceed to book
                    </AdminButton>
                  )}
                </div>
              ) : null}
            />
          ) : section !== 'fleet' ? (
            <AdminDetailGrid fields={detailFields} columns={3} />
          ) : !can('owners') && (
            <AdminFactList fields={readAdminFacts(r, ['category', 'submitted_at'])} />
          )}

          {financeEntries && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h4 className="mb-2 text-[13px] font-semibold text-slate-900">Linked finance entries</h4>
              {financeEntries}
            </div>
          )}

          {!contact && historyContent}

          {!contact && (
            <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex flex-wrap gap-2 print:hidden">
              {files}

              {section === 'drafts' && status === 'draft' && (
                <>
                  <AdminButton variant="secondary" size="sm" onClick={() => open('update')}>
                    Edit draft
                  </AdminButton>
                  <AdminButton variant="primary" size="sm" onClick={() => open('register')}>
                    Continue registration
                  </AdminButton>
                  <AdminButton
                    variant="danger"
                    size="sm"
                    loading={savingDirect === 'archive'}
                    onClick={() =>
                      void saveDirect({
                        action: 'archive',
                        id,
                        revision: r.revision,
                        name: r.name,
                      }, 'archive')
                    }
                  >
                    Archive
                  </AdminButton>
                </>
              )}

              {section === 'drafts' && status === 'submitted' && Boolean(r.listing_id) && (
                <AdminButton variant="secondary" size="sm" loading={duplicating} onClick={() => void duplicateDraft(r)}>
                  Duplicate as new draft
                </AdminButton>
              )}

              {section === 'fleet' && (
                <AdminButton variant="secondary" size="sm" onClick={() => open('update')}>
                  Featured order
                </AdminButton>
              )}

              {section === 'fleet' && status === 'published' && can('calendar') && (
                <AdminButton
                  variant="secondary"
                  size="sm"
                  onClick={() => go('calendar', undefined, {}, 'block', { listing_id: r.id, kind: 'owner' })}
                >
                  Mark unavailable
                </AdminButton>
              )}

              {r.listing_id && section !== 'fleet' ? link('fleet', 'Vehicle', r.listing_id) : null}
              {r.owner_id ? link('owners', 'Owner', r.owner_id) : null}
              {r.customer_id ? link('customers', 'Customer', r.customer_id) : null}
              {r.booking_id ? link('bookings', 'Booking', r.booking_id) : null}
              {r.enquiry_id ? link('enquiries', 'Original enquiry', r.enquiry_id) : null}

              {section === 'fleet' &&
                (['bookings', 'enquiries', 'finance'] as const).map((s) => (
                  <span key={s}>{link(s, human(s), null, { listing_id: r.id })}</span>
                ))}

              {section === 'calendar' && (
                <AdminButton variant="danger" size="sm" onClick={() => open('release')}>
                  Release block
                </AdminButton>
              )}

              {section === 'fleet' && link('calendar', 'Check availability', null, {
                window: String(r.start || today()), view: 'month', listing_id: r.id,
              })}

              {link('activity', 'Activity history', null, { record: r.id })}
            </div>
          )}
        </AdminCard>
      </div>
    );
  }

  function select(r: Item) {
    if (section === 'notifications') {
      admin('ops/notifications', { id: r.id, key: crypto.randomUUID() })
        .then(() => {
          onNoticeRead?.();
          go(r.section === 'vehicles' ? 'fleet' : String(r.section), String(r.record));
        })
        .catch(fail);
    } else if (section === 'dashboard' || f.report) {
      go(
        String(r.section || (r.source ? 'enquiries' : r.full_name && r.category ? 'fleet' : 'owners')),
        r.id,
      );
    } else if (section === 'calendar' && r.booking_id) {
      go('bookings', String(r.booking_id));
    } else if (section === 'calendar' && ['active', 'confirmed', 'tentative', 'awaiting_confirmation'].includes(String(r.status))) {
      go(r.status === 'tentative' ? 'enquiries' : 'bookings', r.id);
    } else {
      go(section, r.id);
    }
  }

  const calendarColumns: AdminColumn<Item>[] = [
    {
      key: 'ref',
      header: 'Reference & Vehicle',
      render: (r) => (
        <div className="flex flex-col items-start gap-1">
          <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
          <span className="text-[13px] font-medium text-[#0F172A]">
            {String(r.listing_title || r.title || r.customer || '—')}
          </span>
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Window',
      render: (r) => (
        <span className="font-mono text-[12.5px] text-[#334155] tabular-nums">
          {formatShortDate(r.start)} → {formatShortDate(r.end)}
        </span>
      ),
    },
    {
      key: 'kind',
      header: 'Type',
      render: (r) => (
        <span className="text-[12.5px] text-[#475569]">
          {r.kind ? human(String(r.kind)) : 'Booking'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status || 'active'} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (r) => (
        <AdminButton
          variant="outline"
          size="xs"
          iconRight={<ArrowRight className="w-3.5 h-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            select(r);
          }}
        >
          Open
        </AdminButton>
      ),
    },
  ];

  const addLabel =
    section === 'calendar'
      ? 'Block dates'
      : section === 'bookings'
        ? 'Create booking'
        : section === 'content'
          ? 'New draft'
          : 'Add';

  const canCreateHere =
    !id && !action && actions[section] && !(section === 'settings' && (data?.count || data?.rows.length));

  return (
    <div className="mvm-admin-clean grid min-w-0 grid-cols-1 gap-5">
      <AdminHeaderActions>
        {stack.length > 1 && (
          <AdminButton
            variant="outline"
            size="sm"
            onClick={back}
            icon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            Back
          </AdminButton>
        )}

        <AdminButton
          variant="secondary"
          size="sm"
          aria-label="Reload"
          onClick={() => navigate(stack)}
          icon={<RefreshCw className={`w-3.5 h-3.5 ${!data && !error ? 'animate-spin' : ''}`} />}
        >
          <span className="hidden md:inline">Reload</span>
        </AdminButton>

        {!id && !action && !hasFinanceSections && can('export') && (!!data?.count || (section === 'dashboard' && !!data?.metrics?.length)) && (
          <AdminButton
            variant="secondary"
            size="sm"
            aria-label="Download as Excel"
            loading={exporting}
            onClick={() =>
              { setExporting(true); void exportAdminExcel(path, section).catch(fail).finally(() => setExporting(false)); }
            }
            icon={<Download className="w-3.5 h-3.5" />}
          >
            <span className="hidden md:inline">Download as Excel</span>
          </AdminButton>
        )}

        {canCreateHere && section !== 'locations' && (
          <AdminButton
            variant="primary"
            size="sm"
            aria-label={addLabel}
            onClick={() => {
              if (section === 'drafts' && locationScope) {
                go(section, undefined, f, actions[section], { city: locationScope });
              } else open(actions[section]);
            }}
            icon={<Plus className="w-3.5 h-3.5" />}
          >
            <span className="hidden sm:inline">{addLabel}</span>
          </AdminButton>
        )}
      </AdminHeaderActions>

      {(stack.length > 1 || Boolean(id) || Boolean(action)) && (
        <AdminBreadcrumbs items={stack.map((item, index) => {
          const current = index === stack.length - 1;
          const record = current && row ? String(row.reference || row.name || row.id) : item.label;
          return {
            label: item.action ? human(item.action) : record || human(item.section),
            onSelect: current ? undefined : () => navigate(stack.slice(0, index + 1)),
          };
        })} />
      )}

      {message && (
        <div
          role="status"
          className="bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] rounded-[12px] px-4 py-3 text-[13px] font-medium flex items-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] rounded-[12px] px-4 py-3 text-[13px] font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!data && !error && (
        <div
          role="status"
          className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 flex items-center justify-center gap-3 text-[#64748B] shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <span
            className="w-5 h-5 rounded-full border-2 border-[#1D4ED8] border-t-transparent animate-spin"
            aria-hidden="true"
          />
          <span className="text-[13.5px] font-medium">Loading {human(section).toLowerCase()}…</span>
        </div>
      )}

      {data &&
        (action === 'specifications' && id ? (
          <VehicleEditor id={id} done={back} cancel={back} />
        ) : action === 'register' && row ? (
          <div className="lv lv-register">
            <Wizard
              initialAnswers={
                (row.answers as Answers | undefined) ?? {
                  ...(row.registration_seed ? prefill(row.registration_seed as Parameters<typeof prefill>[0]) : {}),
                  'vehicle.title': String(row.name),
                  'vehicle.category': String(row.category || ''),
                  'vehicle.city': String(row.city || ''),
                }
              }
              adminDraft={{
                id: row.id,
                revision: Number(row.revision),
                backToDrafts: () => {
                  if (onJump) onJump('drafts', { status: '' });
                  else navigate([{ section: 'drafts', filters: {} }]);
                },
                save: (answers) =>
                  save({
                    key: crypto.randomUUID(),
                    action: 'answers',
                    id: row.id,
                    revision: row.revision,
                    answers,
                  }),
              }}
            />
          </div>
        ) : action ? (
          <OperationForm
            key={action === 'confirm' ? action + ':' + row?.revision : action}
            row={seed || row}
            options={data.choices}
            canFinance={can('finance') && can('recordFinance')}
            fileMB={data.fileMB}
            section={section}
            action={action}
            cancel={back}
            save={save}
          />
        ) : section === 'owners' ? (
          <OwnersView
            data={data}
            row={row}
            path={path}
            filters={f}
            page={page}
            can={can}
            onFilter={filter}
            onGo={go}
            onSelect={select}
            onSave={save}
            onError={fail}
          />
        ) : section === 'customers' ? (
          <CustomersView
            data={data}
            row={row}
            path={path}
            filters={f}
            page={page}
            can={can}
            onFilter={filter}
            onGo={go}
            onSelect={select}
            onSave={save}
            onError={fail}
          />
        ) : section === 'finance' ? (
          <FinanceView
            data={data}
            row={row}
            path={path}
            filters={financeFilters}
            page={page}
            can={can}
            onFilter={filter}
            onGo={go}
            onOpenAction={open}
            onSelect={select}
            onError={fail}
            onPaymentRecorded={(reference) => {
              setMessage(reference ? 'Payment recorded · ' + reference : 'Payment recorded.');
              reload((n) => n + 1);
            }}
          />
        ) : section === 'content' ? (
          <ContentView
            data={data}
            row={row}
            path={path}
            filters={f}
            filterKeys={filters[section]?.split(' ') || []}
            page={page}
            can={can}
            onFilter={filter}
            onSelect={select}
            onOpenAction={open}
            onSave={save}
            onGo={go}
            onError={fail}
          />
        ) : isConfigurationSection(section) ? (
          <ConfigurationView
            section={section}
            data={data}
            row={row}
            path={path}
            filters={f}
            filterKeys={filters[section]?.split(' ') || []}
            page={page}
            can={can}
            onFilter={filter}
            onSelect={select}
            onOpenAction={open}
            onGo={go}
            optionPage={optionPage}
            onOptionPageChange={setOptionPage}
            visibilitySaving={Boolean(savingDirect)}
            onToggleVisibility={(item, enabled) => void saveDirect({
              action: 'set_enabled', id: item.id, revision: item.revision, enabled,
            }, item.id)}
          />
        ) : row ? (
          renderLegacyDetail(row)
        ) : section === 'dashboard' ? (
          <AdminDashboardView
            data={data}
            filters={f}
            page={page}
            can={can}
            onFilter={filter}
            onGo={go}
            onJump={onJump}
            onSelect={select}
          />
        ) : section === 'fleet' || section === 'drafts' ? (
          <VehicleListingsView
            section={section}
            data={data}
            filters={f}
            filterKeys={visibleFilterKeys}
            page={page}
            onFilter={filter}
            onSelect={select}
          />
        ) : section === 'enquiries' ? (
          <EnquiriesView
            data={data}
            path={path}
            filters={f}
            page={page}
            onFilter={filter}
            onSelect={select}
          />
        ) : section === 'bookings' ? (
          <BookingsView
            data={data}
            filters={f}
            page={page}
            onFilter={filter}
            onSelect={select}
          />
        ) : section === 'notifications' ? (
          <NotificationsView
            data={data}
            path={path}
            filters={f}
            filterKeys={filters[section]?.split(' ') || []}
            page={page}
            canRetry={can('settings')}
            onFilter={filter}
            onSelect={select}
            retrying={savingDirect}
            onRetry={(r) => void saveDirect({ action: 'retry', id: r.id, attempt: r.attempt }, r.id)}
          />
        ) : (
          <div className="flex min-w-0 flex-col gap-5">
            {section !== 'calendar' && (
              <FilterToolbar
                section={section}
                path={path}
                filters={f}
                filterKeys={filters[section]?.split(' ') || []}
                report={!!f.report}
                choicesMap={data.choices}
                onApply={filter}
                onReset={() => filter({})}
              />
            )}

            {section === 'calendar' && data.calendar && (
              <AvailabilityCalendar
                start={params.get('window')!}
                end={params.get('until')!}
                entries={data.calendar}
                open={select}
                move={(window) => filter({ ...f, window, page: '0' })}
                vehicles={data.choices.listing_id || []}
                selectedVehicleId={f.listing_id || ''}
                viewMode={f.view || 'week'}
                canBook={can('bookings')}
                onSelectVehicle={(listingId) =>
                  filter({
                    ...f,
                    listing_id: listingId,
                    view: f.view || 'week',
                    page: '0',
                  })
                }
                onChangeView={(viewMode) => filter({ ...f, view: viewMode, page: '0' })}
                onOpenFullForm={(seed, block) =>
                  go(block ? 'calendar' : 'bookings', undefined, block ? f : {}, block ? 'block' : 'create', seed)
                }
                onBlockDay={(day) =>
                  go('calendar', undefined, f, 'block', {
                    ...(f.listing_id ? { listing_id: f.listing_id } : {}),
                    start: day,
                    end: day,
                  })
                }
                onRefresh={() => reload((n) => n + 1)}
                onBookingCreated={(bookingId) => go('bookings', bookingId)}
              />
            )}

            <AdminCard
              title="Calendar Entries"
              subtitle="Bookings, owner blocks, holds, and maintenance windows"
              icon={<CalendarDays className="w-4 h-4" />}
              badge={
                <span className="font-mono text-[12px] font-medium text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-0.5 rounded-full border border-[#BFDBFE] tabular-nums">
                  {data.count} {data.count === 1 ? 'entry' : 'entries'}
                </span>
              }
              padding="none"
              footer={
                <AdminPagination
                  page={page}
                  count={data.count}
                  onPageChange={(nextPage) => filter({ ...f, page: String(nextPage) })}
                />
              }
            >
              <AdminDataTable
                columns={calendarColumns}
                rows={data.rows}
                rowKey={(r) => String(r.id)}
                onRowClick={select}
                ariaLabel="Calendar entries"
                emptyState={{
                  icon: <Calendar className="w-5 h-5" />,
                  title: 'No calendar entries',
                  description: 'No bookings or blocks match the current date window and filters.',
                }}
                mobileRender={(r) => (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference || r.id)}</span>
                      <StatusBadge status={r.status || 'active'} />
                    </div>
                    <p className="text-[13.5px] font-semibold text-[#0F172A]">
                      {String(r.listing_title || r.title || r.customer || '—')}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono text-[12px] text-[#64748B] tabular-nums">
                        {formatShortDate(r.start)} → {formatShortDate(r.end)}
                      </span>
                      <AdminButton
                        variant="outline"
                        size="xs"
                        iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                        onClick={(e) => {
                          e.stopPropagation();
                          select(r);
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
        ))}
    </div>
  );
}
