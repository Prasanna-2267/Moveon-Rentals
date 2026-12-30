import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar, type AdminNavGroup, type AdminNavItem } from './AdminSidebar';

const HeaderPortalContext = createContext<HTMLDivElement | null>(null);

export interface AdminShellProps {
  groups: AdminNavGroup[];
  activeId: string;
  title: string;
  subtitle?: string;
  adminName: string;
  workspace?: string;
  badges?: Record<string, number>;
  headerActions?: ReactNode;
  onSelectNav: (item: AdminNavItem) => void;
  onLogout: () => void;
  children: ReactNode;
}

export function AdminShell({
  groups,
  activeId,
  title,
  subtitle,
  adminName,
  workspace,
  badges,
  headerActions,
  onSelectNav,
  onLogout,
  children,
}: AdminShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null);

  return (
    <HeaderPortalContext.Provider value={portalTarget}>
      <div className="mvm-admin mvm-admin-clean min-h-screen flex flex-col lg:flex-row bg-[#F5F5F7] text-[#334155] antialiased">
        <AdminSidebar
          workspace={workspace}
          groups={groups}
          activeId={activeId}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onSelect={(item) => {
            onSelectNav(item);
            setSidebarOpen(false);
          }}
          badges={badges}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <AdminHeader
            workspace={workspace}
            title={title}
            subtitle={subtitle}
            activeId={activeId}
            adminName={adminName}
            onOpenSidebar={() => setSidebarOpen((s) => !s)}
            onLogout={onLogout}
            actions={headerActions}
            portalRef={setPortalTarget}
          />

          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </HeaderPortalContext.Provider>
  );
}

export function AdminHeaderActions({ children }: { children: ReactNode }) {
  const portalTarget = useContext(HeaderPortalContext);
  if (!portalTarget) return null;
  return createPortal(children, portalTarget);
}
