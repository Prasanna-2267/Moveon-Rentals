import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Inbox,
  MapPin,
  PauseCircle,
  Truck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { AdminRequests } from '../components/AdminRequests';
import { Operations } from '../components/Operations';
import { AdminSelect } from '../components/admin/AdminSelect';
import { AdminAuthScreen } from '../components/admin/auth/AdminAuthScreen';
import { AdminShell } from '../components/admin/layout/AdminShell';
import { AdminSegmentedTabs, type SegmentedTabItem } from '../components/admin/ui/AdminSegmentedTabs';
import { admin } from '../services/admin';
import { useLocationContext } from '../context/locationContextStore';
import { hiddenAdminSections, tabs, type Filters } from '../services/operations';

const PRIMARY_NAV = tabs.filter(({ id }) => !hiddenAdminSections.has(id));
import { useInbox } from '../services/useInbox';

const NAV_GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Overview', ids: ['dashboard', 'notifications'] },
  { title: 'Core Operations', ids: ['vehicles', 'enquiries', 'bookings', 'calendar'] },
  { title: 'Partners & Finance', ids: ['owners', 'customers', 'finance'] },
  { title: 'Configuration', ids: ['options', 'locations'] },
];

const LOCATION_SECTIONS = new Set(['vehicles', 'bookings', 'calendar', 'enquiries', 'owners', 'customers']);

const SECTION_SUBTITLES: Record<string, string> = {
  dashboard: 'Marketplace overview',
  notifications: 'System notification log and unread alerts',
  vehicles: 'Fleet inventory, owner listing requests, and review approvals',
  enquiries: 'Customer leads, event requests, and owner availability tracking',
  bookings: 'Active rentals, handovers, agreements, and return schedules',
  calendar: 'Fleet availability schedule and date blocks',
  owners: 'Registered vehicle partners, verification, and payouts',
  customers: 'Customer directory, bookings, and enquiry history',
  finance: 'Customer payments and owner settlements',
  options: 'Vehicle categories and commercial kitchen equipment options',
  locations: 'Service cities, states, and coverage areas',
};

interface VehicleSubviewDef extends SegmentedTabItem {
  requiresOwners?: boolean;
}

const PRIMARY_VEHICLE_VIEWS: VehicleSubviewDef[] = [
  {
    id: 'requests',
    label: 'Listing Requests',
    icon: <Inbox className="w-3.5 h-3.5" />,
    requiresOwners: true,
  },
  { id: 'fleet', label: 'All Vehicles', icon: <Truck className="w-3.5 h-3.5" /> },
  { id: 'submitted', label: 'Pending Approvals', icon: <Clock className="w-3.5 h-3.5" /> },
  { id: 'published', label: 'Published', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  { id: 'inactive', label: 'Inactive', icon: <PauseCircle className="w-3.5 h-3.5" /> },
  { id: 'rejected', label: 'Rejected', icon: <XCircle className="w-3.5 h-3.5" /> },
  { id: 'deleted', label: 'Deleted', icon: <Trash2 className="w-3.5 h-3.5" /> },
];

export function AdminDashboardPage() {
  return <AdminAuthScreen>{(name, logout) => <Dashboard name={name} logout={logout} />}</AdminAuthScreen>;
}

function Dashboard({ name, logout }: { name: string; logout: () => void }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [access, setAccess] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [vehicleView, setView] = useState('requests');
  const [unreadNotices, setUnreadNotices] = useState(0);
  const [savedFilters, setSavedFilters] = useState<Record<string, Filters>>({});
  const [jumpTick, setJumpTick] = useState(0);
  const [allLocations, setAllLocations] = useState(false);
  const [vehicleDetailScope, setVehicleDetailScope] = useState('');
  const { selectedCity, serviceCities, selectCity } = useLocationContext();
  const primaryVehicleTabs = PRIMARY_VEHICLE_VIEWS.filter(
    (v) => (!v.requiresOwners || access.includes('owners')) &&
      (v.id !== 'deleted' || access.includes('deleteListings')),
  );
  const activeVehicleView = primaryVehicleTabs.some((t) => t.id === vehicleView)
    ? vehicleView
    : 'fleet';
  const adminLocation = allLocations ? '' : selectedCity;
  const locationScope = LOCATION_SECTIONS.has(activeTab) ? adminLocation : undefined;
  const vehicleScope = activeTab + ':' + activeVehicleView + ':' + jumpTick + ':' + adminLocation;
  const viewingVehicle = vehicleDetailScope === vehicleScope;
  const setVehicleDetail = useCallback((opened: boolean) => {
    setVehicleDetailScope(opened ? vehicleScope : '');
  }, [vehicleScope]);
  const configuredCities = new Map(serviceCities.map(({ name, state }) => [name, state]));
  const locationOptions = [
    { id: '', label: 'All locations' },
    ...[...configuredCities.keys()].sort((a, b) => a.localeCompare(b)).map((city) => ({
      id: city,
      label: city,
    })),
  ];

  const refreshNotices = (p: string[]) => {
    if (!p.includes('notifications')) return;
    admin<{ count: number }>('ops/notifications?unreadCount=1')
      .then((d) => setUnreadNotices(d.count))
      .catch(() => {});
  };

  useEffect(() => {
    admin<string[]>('ops/access')
      .then((p) => {
        setAccess(p);
        setActiveTab(PRIMARY_NAV.find((t) => p.includes(t.id))?.id || '');
        if (!p.includes('owners')) {
          setView((prev) => (prev === 'requests' ? 'fleet' : prev));
        }
        refreshNotices(p);
      })
      .catch((e) => setError(e.message));
  }, []);

  const inbox = useInbox(access.includes('enquiries'));

  useEffect(() => {
    if (!access.includes('notifications')) return;
    const update = () => refreshNotices(access);
    const timer = window.setInterval(update, 60000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [access]);

  const handleNavClick = (item: { id: string; label: string }) => {
    inbox.refresh();
    refreshNotices(access);
    if (item.id !== activeTab) setVehicleDetailScope('');
    setActiveTab(item.id);
  };

  const activeNav = PRIMARY_NAV.find((t) => t.id === activeTab);

  const sidebarGroups = NAV_GROUPS.map((group) => ({
    title: group.title,
    items: PRIMARY_NAV.filter((t) => group.ids.includes(t.id) && access.includes(t.id)).map((t) => ({
      id: t.id,
      label: t.label,
    })),
  }));

  return (
    <AdminShell
      groups={sidebarGroups}
      activeId={activeTab}
      title={activeNav?.label || 'Operations'}
      subtitle={SECTION_SUBTITLES[activeTab]}
      adminName={name}
      badges={{
        enquiries: inbox.count,
        notifications: unreadNotices,
      }}
      onSelectNav={handleNavClick}
      onLogout={logout}
    >
      {error && (
        <div
          role="alert"
          className="rounded-[12px] bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] px-4 py-3 flex items-center gap-2.5 text-[13px] font-medium"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {locationScope !== undefined && !viewingVehicle && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-[#334155]">
              <MapPin className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              Location
            </span>
            <AdminSelect
              className="w-52 max-w-full"
              ariaLabel="Location"
              options={locationOptions}
              value={locationScope}
              onChange={(city) => {
                if (city === locationScope) return;
                setAllLocations(!city);
                if (city) selectCity(city, { stateName: configuredCities.get(city), showLoader: false });
                setSavedFilters((previous) => Object.fromEntries(
                  Object.entries(previous).map(([key, filters]) => [
                    key,
                    LOCATION_SECTIONS.has(key.split(':')[0])
                      ? { ...filters, page: '0', ...(key === 'calendar:' ? { listing_id: '' } : {}) }
                      : filters,
                  ]),
                ));
              }}
            />
          </div>
      )}
      {activeTab === 'vehicles' && !viewingVehicle && (
          <AdminSegmentedTabs
            items={primaryVehicleTabs}
            value={activeVehicleView}
            onChange={(next) => {
              if (next === activeVehicleView) setJumpTick((n) => n + 1);
              setView(next);
            }}
            ariaLabel="Vehicle listing views"
          />
      )}

      {activeTab && access.includes(activeTab) ? (
        activeTab === 'vehicles' && activeVehicleView === 'requests' && access.includes('owners') ? (
          <AdminRequests key={vehicleScope} location={adminLocation} access={access} onDetailChange={setVehicleDetail} />
        ) : (
          <Operations
            key={activeTab + activeVehicleView + ':' + jumpTick + ':' + (locationScope ?? '')}
            access={access}
            initial={activeTab === 'vehicles' ? 'fleet' : activeTab}
            view={activeTab === 'vehicles' ? (activeVehicleView === 'requests' ? 'fleet' : activeVehicleView) : ''}
            locationScope={locationScope}
            onVehicleDetailChange={setVehicleDetail}
            initialFilters={
              activeTab === 'vehicles'
                ? { ...savedFilters['vehicles:' + activeVehicleView], page: '0' }
                : activeTab === 'finance'
                  ? { city: selectedCity, ...savedFilters['finance:'] }
                : savedFilters[activeTab + ':']
            }
            onFiltersChange={(filters) => {
              const k = activeTab + ':' + (activeTab === 'vehicles' ? activeVehicleView : '');
              setSavedFilters((prev) => ({ ...prev, [k]: filters }));
            }}
            onJump={(targetSection, targetFilters) => {
              if (hiddenAdminSections.has(targetSection)) return;
              if (targetSection === 'drafts') {
                setSavedFilters((prev) => ({
                  ...prev,
                  'vehicles:fleet': { ...prev['vehicles:fleet'], ...targetFilters, page: '0' },
                }));
                setView('fleet');
                setActiveTab('vehicles');
              } else if (targetSection === 'fleet') {
                const st = targetFilters.status || '';
                const v =
                  st === 'submitted,under_review'
                    ? 'submitted'
                    : st === 'published'
                      ? 'published'
                      : st === 'inactive'
                        ? 'inactive'
                        : st === 'rejected'
                          ? 'rejected'
                          : 'fleet';
                setSavedFilters((prev) => ({ ...prev, ['vehicles:' + v]: targetFilters }));
                setView(v);
                setActiveTab('vehicles');
              } else {
                setSavedFilters((prev) => ({ ...prev, [targetSection + ':']: targetFilters }));
                setActiveTab(targetSection);
              }
              setJumpTick((n) => n + 1);
            }}
            onNoticeRead={() => refreshNotices(access)}
            onEnquiryChanged={() => inbox.refresh()}
          />
        )
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-8 text-center text-[#64748B] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-[13.5px]">No accessible sections.</p>
        </div>
      )}
    </AdminShell>
  );
}
