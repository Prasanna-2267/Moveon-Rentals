import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CalendarCheck,
  CalendarDays,
  ExternalLink,
  FileText,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';

export interface AdminNavItem {
  id: string;
  label: string;
}

export interface AdminNavGroup {
  title: string;
  items: AdminNavItem[];
}

export interface AdminSidebarProps {
  groups: AdminNavGroup[];
  activeId: string;
  open: boolean;
  onClose: () => void;
  onSelect: (item: AdminNavItem) => void;
  badges?: Record<string, number>;
  workspace?: string;
}

const NAV_ICONS: Record<string, ReactNode> = {
  dashboard: <LayoutDashboard className="w-4 h-4" />,
  notifications: <Bell className="w-4 h-4" />,
  vehicles: <Truck className="w-4 h-4" />,
  enquiries: <MessageSquare className="w-4 h-4" />,
  bookings: <CalendarCheck className="w-4 h-4" />,
  calendar: <CalendarDays className="w-4 h-4" />,
  owners: <UserCheck className="w-4 h-4" />,
  customers: <Users className="w-4 h-4" />,
  finance: <Wallet className="w-4 h-4" />,
  options: <SlidersHorizontal className="w-4 h-4" />,
  locations: <MapPin className="w-4 h-4" />,
  content: <FileText className="w-4 h-4" />,
  staff: <ShieldCheck className="w-4 h-4" />,
  settings: <Settings className="w-4 h-4" />,
};

export function AdminSidebar({
  groups,
  activeId,
  open,
  onClose,
  onSelect,
  badges = {},
  workspace,
}: AdminSidebarProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/25 backdrop-blur-[2px] lg:hidden print:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        id="admin-sidebar"
        className={`${
          open
            ? 'flex fixed inset-y-0 left-0 z-50 w-[268px] shadow-[0_20px_44px_-8px_rgba(15,23,42,0.18)]'
            : 'hidden'
        } lg:flex lg:w-[250px] lg:sticky lg:top-0 lg:h-screen lg:shrink-0 bg-white border-r border-[#E2E8F0] flex-col justify-between p-3.5 overflow-y-auto print:hidden`}
      >
        <div className="flex flex-col gap-5">
          {/* Brand Header */}
          <div className="flex items-center justify-between px-2 pt-1 pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[8px] bg-[#1D4ED8] text-white flex items-center justify-center shadow-[0_1px_2px_rgba(29,78,216,0.28)] shrink-0">
                <Truck className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="text-[14.5px] font-semibold tracking-[-0.02em] text-[#0F172A] block leading-none">
                  MOVEON
                </span>
                <p className="text-[11px] font-medium text-[#64748B] mt-1 leading-none">
                  {workspace || 'Admin Operations'}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-clean=""
              onClick={onClose}
              className="lg:hidden p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Grouped Navigation */}
          <nav className="flex flex-col gap-4" aria-label={workspace ? workspace + ' navigation' : 'Admin Navigation'}>
            {groups.map((group) => {
              if (!group.items.length) return null;
              return (
                <div key={group.title} className="flex flex-col gap-0.5">
                  <span className="px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] mb-1">
                    {group.title}
                  </span>
                  {group.items.map((item) => {
                    const isActive = activeId === item.id;
                    const badgeCount = badges[item.id] ?? 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-clean=""
                        onClick={() => onSelect(item)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`group relative flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-left text-[13.5px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/35 ${
                          isActive
                            ? 'bg-[#EFF6FF] text-[#1E40AF] font-semibold'
                            : 'text-[#334155] font-medium hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`inline-flex items-center shrink-0 transition-colors ${
                              isActive ? 'text-[#1D4ED8]' : 'text-[#64748B] group-hover:text-[#0F172A]'
                            }`}
                            aria-hidden="true"
                          >
                            {NAV_ICONS[item.id] ?? <LayoutDashboard className="w-4 h-4" />}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {badgeCount > 0 && (
                          <strong
                            className={`inline-flex items-center justify-center rounded-full whitespace-nowrap text-[11px] font-semibold px-1.5 py-0.5 tabular-nums leading-none ${
                              item.id === 'notifications'
                                ? 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]'
                                : 'bg-[#1D4ED8] text-white'
                            }`}
                          >
                            {badgeCount}
                          </strong>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Footer Link */}
        <div className="pt-3.5 mt-4 border-t border-[#E2E8F0]">
          <Link
            to="/"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[12.5px] font-medium text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#EFF6FF] hover:text-[#1E40AF] hover:border-[#BFDBFE] transition-colors"
          >
            <span className="flex items-center gap-2">
              <Store className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <span>Public Marketplace</span>
            </span>
            <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
          </Link>
        </div>
      </aside>
    </>
  );
}
