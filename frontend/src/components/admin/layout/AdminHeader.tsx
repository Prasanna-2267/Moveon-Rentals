import type { ReactNode } from 'react';
import {
  Bell,
  CalendarCheck,
  CalendarDays,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { AdminButton } from '../ui/AdminButton';

export interface AdminHeaderProps {
  title: string;
  subtitle?: string;
  activeId?: string;
  adminName: string;
  workspace?: string;
  onOpenSidebar: () => void;
  onLogout: () => void;
  actions?: ReactNode;
  portalRef?: (el: HTMLDivElement | null) => void;
}

const HEADER_ICONS: Record<string, ReactNode> = {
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

export function AdminHeader({
  title,
  subtitle,
  activeId,
  adminName,
  workspace,
  onOpenSidebar,
  onLogout,
  actions,
  portalRef,
}: AdminHeaderProps) {
  const icon = activeId ? HEADER_ICONS[activeId] : null;

  return (
    <header className="print:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 h-14 sm:h-[60px] flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          data-clean=""
          onClick={onOpenSidebar}
          className="lg:hidden w-9 h-9 rounded-[8px] border border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A] inline-flex items-center justify-center transition-colors shrink-0"
          aria-label={workspace ? 'Open partner menu' : 'Open admin menu'}
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <span
              className="hidden sm:inline-flex w-8 h-8 rounded-[8px] bg-[#EFF6FF] border border-[#DBEAFE] text-[#1D4ED8] items-center justify-center shrink-0"
              aria-hidden="true"
            >
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h1
              id="page-heading"
              className="text-[16px] sm:text-[18px] font-semibold text-[#0F172A] tracking-[-0.015em] truncate leading-tight"
            >
              {title}
            </h1>
            {subtitle && (
              <p className="hidden md:block text-[12px] text-[#64748B] truncate leading-tight mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <div ref={portalRef} className="peer flex items-center gap-2 empty:hidden">
          {actions}
        </div>
        <span
          className="hidden sm:inline-block peer-empty:hidden h-5 w-px bg-[#E2E8F0] mx-0.5"
          aria-hidden="true"
        />

        <span className="hidden sm:inline-flex items-center gap-2 h-8 px-3 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] font-medium text-[#334155]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" aria-hidden="true" />
          <span className={workspace ? 'max-w-36 truncate' : undefined}>{adminName}</span>
        </span>

        <AdminButton
          variant="secondary"
          size="sm"
          aria-label="Sign out"
          onClick={onLogout}
          icon={<LogOut className="w-3.5 h-3.5" />}
        >
          <span className="hidden sm:inline">Sign out</span>
          <span className="sm:hidden">Exit</span>
        </AdminButton>
      </div>
    </header>
  );
}
