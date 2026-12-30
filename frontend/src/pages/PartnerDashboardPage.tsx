import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarCheck, CalendarDays, LoaderCircle, LogIn, RefreshCw, Truck, UserRound } from 'lucide-react';
import { AdminShell } from '../components/admin/layout/AdminShell';
import { AdminCard } from '../components/admin/ui/AdminCard';
import { AdminButton } from '../components/admin/ui/AdminButton';
import { AdminFactList } from '../components/admin/ui/AdminFactList';
import { ADMIN_INPUT_CLASS, ADMIN_SURFACE_CARD, adminButtonClass } from '../components/admin/ui/tokens';
import { formatShortDate, formatStatusLabel } from '../components/admin/adminUi';
import { StatusBadge } from '../components/admin/StatusBadge';
import { NoVehicles, PartnerError } from '../components/partner/PartnerControls';
import { PartnerCalendar } from '../components/partner/PartnerCalendar';
import { PartnerBookings, PartnerVehicles } from '../components/partner/PartnerFleet';
import { PartnerFinance } from '../components/partner/PartnerFinance';
import { PartnerApplications } from '../components/partner/PartnerApplications';
import { PartnerListingDetails } from '../components/partner/PartnerListingDetails';
import { type PartnerDashboard, type PartnerOwner, partnerRequest } from '../services/partner';

const pages = {
  dashboard: { label: 'Dashboard', subtitle: 'Your vehicles, listing applications, and rentals' },
  owners: { label: 'My profile', subtitle: 'Contact and address information on your Moveon owner profile' },
  applications: { label: 'Listing applications', subtitle: 'Review status and decisions for your submitted vehicles' },
  vehicles: { label: 'My vehicles', subtitle: 'Published vehicles and listing applications' },
  calendar: { label: 'Availability calendar', subtitle: 'Rental dates, pickup and drop-off, and reserved days' },
  bookings: { label: 'Bookings', subtitle: 'Confirmed rentals and booking history by vehicle' },
  finance: { label: 'Invoices & payments', subtitle: 'Submit booking invoices and track owner payments' },
};
type Page = keyof typeof pages;
const nav = [
  { title: 'Overview', items: (['dashboard', 'applications', 'owners'] as const).map((id) => ({ id, label: pages[id].label })) },
  { title: 'Rentals', items: (['vehicles', 'calendar', 'bookings'] as const).map((id) => ({ id, label: pages[id].label })) },
  { title: 'Finance', items: [{ id: 'finance', label: pages.finance.label }] },
];

function PartnerProfile({ owner }: { owner: PartnerOwner }) {
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <AdminCard title="Owner details" subtitle={owner.reference} icon={<UserRound size={17} />}>
      <AdminFactList columns fields={[
        { label: 'Full name', value: owner.full_name },
        { label: 'Account type', value: formatStatusLabel(owner.owner_type) },
        ...(owner.business_name ? [{ label: 'Business name', value: owner.business_name }] : []),
        ...(owner.business_contact ? [{ label: 'Business contact', value: owner.business_contact }] : []),
        { label: 'Email', value: <a className="text-blue-700 hover:underline" href={'mailto:' + owner.email}>{owner.email}</a> },
        { label: 'Mobile', value: <a className="text-blue-700 hover:underline" href={'tel:' + owner.mobile}>{owner.mobile}</a> },
        { label: 'WhatsApp', value: owner.whatsapp },
        { label: 'Preferred contact', value: owner.contact_preference === 'whatsapp' ? 'WhatsApp' : formatStatusLabel(owner.contact_preference) },
      ]} />
    </AdminCard>
    <AdminCard title="Registered address">
      <AdminFactList columns fields={[
        { label: 'Street address', value: owner.address },
        { label: 'City', value: owner.city },
        { label: 'State', value: owner.state },
        { label: 'PIN code', value: owner.pin },
      ]} />
      <Link to="/contact" className="mt-4 inline-block text-sm font-semibold text-blue-700 hover:underline">Contact Moveon to update your details</Link>
    </AdminCard>
  </div>;
}

function PartnerOverview({ dashboard, go }: { dashboard: PartnerDashboard; go: (view: Page, vehicle?: string) => void }) {
  const upcoming = dashboard.bookings
    .filter((row) => row.status === 'active' || (row.status === 'confirmed' && row.end >= dashboard.today))
    .sort((a, b) => a.start.localeCompare(b.start));
  const metrics = [
    { title: 'Published vehicles', value: dashboard.vehicles.length, page: 'vehicles', icon: <Truck size={17} /> },
    { title: 'Open rentals', value: upcoming.length, page: 'bookings', icon: <CalendarCheck size={17} /> },
  ] as const;
  return <>
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#153571] bg-[#173B86] px-4 py-4 text-white sm:px-6 sm:py-5">
      <div className="min-w-0">
        <h2 className="break-words text-xl font-semibold tracking-tight sm:text-2xl">{dashboard.owner.full_name}</h2>
        <p className="mt-1 flex flex-wrap gap-x-2 break-words text-xs text-blue-100">
          {dashboard.owner.business_name && <span>{dashboard.owner.business_name}</span>}
          <span>{dashboard.owner.reference}</span>
        </p>
      </div>
      <AdminButton size="sm" icon={<UserRound size={16} />} onClick={() => go('owners')}>View my profile</AdminButton>
    </section>
    <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
      {metrics.map(({ title, value, page, icon }) => (
        <button key={page} data-clean="" type="button" onClick={() => go(page)}
          className={`${ADMIN_SURFACE_CARD} group flex min-w-0 items-start gap-2 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:items-center sm:gap-3 sm:px-4`}>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700 sm:size-10" aria-hidden="true">{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium leading-snug text-slate-600 sm:text-sm">{title}</span>
            <strong className="mt-0.5 block text-xl font-semibold leading-tight text-slate-900 tabular-nums sm:text-2xl">{value}</strong>
          </span>
          <ArrowRight size={16} className="hidden shrink-0 text-slate-500 group-hover:text-blue-700 sm:block" aria-hidden="true" />
        </button>
      ))}
    </div>
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <PartnerApplications applications={dashboard.applications} />
      <AdminCard title="Upcoming rentals" icon={<CalendarDays size={16} />} padding="none"
        actions={<AdminButton size="sm" variant="outline" onClick={() => go('calendar')}>Open calendar</AdminButton>}>
        {upcoming.length ? <ul className="divide-y divide-slate-100">
          {upcoming.slice(0, 5).map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold text-slate-900">{row.vehicle}</p>
              <p className="mt-1 text-xs text-slate-600">{row.reference} · {formatShortDate(row.start)} – {formatShortDate(row.end)}</p>
              <StatusBadge status={row.status} className="mt-1.5" />
            </div>
            <AdminButton size="sm" onClick={() => go('bookings', row.listing_id)}>View bookings</AdminButton>
          </li>)}
        </ul> : <div className="grid justify-items-center gap-2 px-4 py-7 text-center">
          <span className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-600">
            <CalendarDays size={17} aria-hidden="true" />
          </span>
          <p className="text-sm text-slate-600">No active or upcoming rentals.</p>
        </div>}
      </AdminCard>
    </div>
  </>;
}

export function PartnerDashboardPage() {
  const [params, setParams] = useSearchParams();
  const rawView = params.get('view') ?? '';
  const view = Object.hasOwn(pages, rawView) ? rawView as Page : 'dashboard';
  const selected = params.get('vehicle') ?? '';
  const [dashboard, setDashboard] = useState<PartnerDashboard>();
  const [configured, setConfigured] = useState<boolean>();
  const [testConfigured, setTestConfigured] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const request = useRef<AbortController | null>(null);
  const oauthError = params.get('auth_error');

  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setLoading(true);
    setError('');
    try {
      const result = await partnerRequest<PartnerDashboard>('dashboard', { signal });
      if (signal.aborted) return;
      setDashboard(result);
      setSignedOut(false);
      setRefreshCount((count) => count + 1);
    } catch (failure) {
      if (signal.aborted) return;
      const err = failure as Error & { status?: number };
      if (err.status === 401 || err.status === 403) {
        setDashboard(undefined);
        setSignedOut(true);
        if (err.status === 403) setError(err.message);
        try {
          const provider = await partnerRequest<{ configured: boolean; testConfigured: boolean }>('auth/provider', { signal });
          if (!signal.aborted) {
            setConfigured(provider.configured);
            setTestConfigured(provider.testConfigured);
          }
        } catch (providerError) {
          if (!signal.aborted) setError((providerError as Error).message);
        }
      } else setError(err.message);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => {
      cancelAnimationFrame(frame);
      request.current?.abort();
    };
  }, [refresh]);
  const sessionLost = useCallback(() => { void refresh(); }, [refresh]);
  const signedIn = Boolean(dashboard);
  useEffect(() => {
    if (!signedIn) return;
    let request: AbortController | undefined;
    const sync = () => {
      if (document.visibilityState !== 'visible' || request) return;
      const controller = new AbortController();
      request = controller;
      void partnerRequest<PartnerDashboard>('dashboard', { signal: controller.signal }).then((next) => {
        if (!controller.signal.aborted) {
          setDashboard((current) => current ? next : current);
          setRefreshCount((count) => count + 1);
        }
      }).catch((failure: Error & { status?: number }) => {
        if (!controller.signal.aborted && [401, 403].includes(failure.status ?? 0)) void refresh();
      }).finally(() => { request = undefined; });
    };
    const timer = window.setInterval(sync, 15_000);
    window.addEventListener('focus', sync);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [signedIn, refresh]);

  function go(next: Page, vehicle?: string) {
    const nextParams = new URLSearchParams();
    if (next !== 'dashboard') nextParams.set('view', next);
    if (vehicle) nextParams.set('vehicle', vehicle);
    setParams(nextParams);
  }

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await partnerRequest('logout', { body: {} });
      setDashboard(undefined);
      setSignedOut(true);
      go('dashboard');
      await refresh();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSigningOut(false);
    }
  }

  async function signInTestOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signingIn) return;
    setError('');
    setSigningIn(true);
    const form = new FormData(event.currentTarget);
    try {
      await partnerRequest('auth/test-login', { body: { email: form.get('email'), password: form.get('password') } });
      go('dashboard');
      await refresh();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSigningIn(false);
    }
  }

  if (!dashboard) {
    return <main className="mvm-admin mvm-admin-clean grid min-h-screen place-items-center bg-[#F5F5F7] p-4 text-slate-700">
      <div className="w-full max-w-md">
        <AdminCard padding="lg">
          <div className="mb-5 grid size-12 place-items-center rounded-xl bg-blue-700 text-white"><Truck size={23} aria-hidden="true" /></div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Moveon Partner Portal</h1>
          <p className="mb-5 mt-2 text-sm leading-6">Manage your vehicles and track rentals and payouts.</p>
          {loading ? <p role="status" className="flex items-center gap-2 text-sm"><LoaderCircle size={16} className="animate-spin" /> Loading partner access…</p>
            : <div className="grid gap-3">
              {(error || oauthError) && <PartnerError message={error || oauthError || ''} onRetry={!signedOut || configured === undefined ? refresh : undefined} />}
              {signedOut && (configured
                ? <><a data-clean="" className={adminButtonClass('primary', 'lg')} href="/api/partner/auth/google/start">
                  <LogIn size={17} aria-hidden="true" /> Continue with Google
                </a><p className="text-xs leading-relaxed text-slate-600">Use the Google email you entered on your listing.</p></>
                : configured === false && !testConfigured && <p className="text-sm text-slate-600">Partner sign-in is unavailable. Contact Moveon for access.</p>)}
              {signedOut && testConfigured && <form onSubmit={signInTestOwner} className="grid gap-2.5 rounded-xl border border-slate-200 p-3">
                <h2 className="text-sm font-semibold text-slate-900">Test owner sign-in</h2>
                <label className="grid gap-1 text-xs font-medium">Test owner email
                  <input name="email" type="email" autoComplete="username" required className={ADMIN_INPUT_CLASS} />
                </label>
                <label className="grid gap-1 text-xs font-medium">Password
                  <input name="password" type="password" autoComplete="current-password" required className={ADMIN_INPUT_CLASS} />
                </label>
                <AdminButton type="submit" loading={signingIn}>Sign in as test owner</AdminButton>
              </form>}
              <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                <Link className="font-semibold text-blue-700 hover:underline" to="/">Back to Moveon</Link>
                <Link className="font-semibold text-blue-700 hover:underline" to="/contact">Contact Moveon</Link>
              </div>
            </div>}
        </AdminCard>
      </div>
    </main>;
  }

  const calendarVehicle = dashboard.vehicles.find(({ id }) => id === selected) ?? dashboard.vehicles[0];
  return <AdminShell workspace="Partner Portal" groups={nav} activeId={view} title={pages[view].label}
    subtitle={pages[view].subtitle} adminName={dashboard.owner.full_name}
    onSelectNav={(item) => go(item.id as Page)} onLogout={logout}
    headerActions={<AdminButton aria-label="Reload partner dashboard" loading={loading} disabled={signingOut}
      icon={<RefreshCw size={15} />} onClick={refresh} />}>
    {error && <PartnerError message={error} onRetry={refresh} />}
    {view === 'dashboard' && <PartnerOverview dashboard={dashboard} go={go} />}
    {view === 'applications' && <PartnerApplications applications={dashboard.applications} />}
    {view === 'owners' && <PartnerProfile owner={dashboard.owner} />}
    {view === 'vehicles' && (selected
      ? <PartnerListingDetails key={selected} id={selected} onBack={() => go('vehicles')} onSessionLost={sessionLost} refreshCount={refreshCount} />
      : <PartnerVehicles vehicles={dashboard.vehicles} applications={dashboard.applications} onDetails={(id) => go('vehicles', id)}
        onCalendar={(id) => go('calendar', id)} onBookings={(id) => go('bookings', id)} />)}
    {view === 'calendar' && (calendarVehicle ? <PartnerCalendar vehicle={calendarVehicle} vehicles={dashboard.vehicles} today={dashboard.today}
      onVehicle={(id) => go('calendar', id)} onSessionLost={sessionLost} refreshCount={refreshCount} /> : <NoVehicles />)}
    {view === 'bookings' && <PartnerBookings bookings={dashboard.bookings} vehicles={dashboard.vehicles} selected={selected}
      onVehicle={(id) => go('bookings', id)} />}
    {view === 'finance' && <PartnerFinance dashboard={dashboard} onRefresh={refresh} onSessionLost={sessionLost} />}
  </AdminShell>;
}
