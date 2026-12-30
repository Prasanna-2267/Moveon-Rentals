import { useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, Loader2, ShieldCheck, Truck } from 'lucide-react';
import { admin } from '../../../services/admin';
import { AdminButton } from '../ui/AdminButton';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS, adminButtonClass } from '../ui/tokens';

export interface AdminAuthScreenProps {
  children: (name: string, logout: () => void) => ReactNode;
}

export function AdminAuthScreen({ children }: AdminAuthScreenProps) {
  const [name, setName] = useState<string | null>(null);
  const [provider, setProvider] = useState<{ provider: 'google' | 'local'; configured: boolean }>();
  const [error, setError] = useState(
    () => new URLSearchParams(window.location.search).get('auth_error') || '',
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const reset = () => setName('');
    window.addEventListener('admin-expired', reset);
    admin<{ admin: string }>('me')
      .then((v) => setName(v.admin))
      .catch(reset);
    admin<{ provider: 'google' | 'local'; configured: boolean }>('provider')
      .then(setProvider)
      .catch((err) => setError(err.message));
    const authError = new URLSearchParams(window.location.search).get('auth_error');
    if (authError) window.history.replaceState({}, '', window.location.pathname);
    return () => window.removeEventListener('admin-expired', reset);
  }, []);

  if (name === null || !provider) {
    return (
      <main className="mvm-admin mvm-admin-clean min-h-screen bg-[#F5F5F7] grid place-items-center p-4">
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center gap-3 text-[#334155]">
          <Loader2 className="w-4 h-4 text-[#1D4ED8] animate-spin shrink-0" aria-hidden="true" />
          <span className="text-[13.5px] font-medium">Checking admin session…</span>
        </div>
      </main>
    );
  }

  if (name) {
    return children(name, () => {
      void admin('logout', {})
        .then(() => setName(''))
        .catch(() => window.location.reload());
    });
  }

  if (provider.provider === 'google') {
    return (
      <main className="mvm-admin mvm-admin-clean min-h-screen bg-[#F5F5F7] grid place-items-center p-4">
        <section className="bg-white border border-[#E2E8F0] rounded-[12px] p-6 sm:p-8 max-w-md w-full shadow-[0_1px_2px_rgba(15,23,42,0.04)] grid gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-[8px] bg-[#1D4ED8] text-white inline-flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[#1D4ED8]">
              MOVEON · ADMIN
            </span>
          </div>

          <div>
            <h1 className="text-[20px] font-semibold text-[#0F172A] tracking-[-0.02em]">
              Sign in to Admin Operations
            </h1>
            <p className="text-[13.5px] text-[#64748B] mt-1.5 leading-relaxed">
              Use an authorized Google account. Access is restricted by the server-side admin email allowlist.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {provider.configured ? (
            <a
              className={adminButtonClass('primary', 'lg', 'w-full')}
              href="/api/auth/google/start"
            >
              Continue with Google
            </a>
          ) : (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Google sign-in is not configured. Add the required values to the root .env file and restart the app.
              </span>
            </div>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="mvm-admin mvm-admin-clean min-h-screen bg-[#F5F5F7] grid place-items-center p-4">
      <form
        className="bg-white border border-[#E2E8F0] rounded-[12px] p-6 sm:p-8 max-w-md w-full shadow-[0_1px_2px_rgba(15,23,42,0.04)] grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            setName(
              (await admin<{ admin: string }>('login', Object.fromEntries(new FormData(e.currentTarget))))
                .admin,
            );
            setError('');
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-[8px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] inline-flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[#1D4ED8]">
            MOVEON · LOCAL ADMIN
          </span>
        </div>

        <h1 className="text-[20px] font-semibold text-[#0F172A] tracking-[-0.02em]">
          Sign in to review listings
        </h1>

        <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
          <span>Admin name</span>
          <input
            required
            data-clean=""
            name="name"
            pattern="[a-zA-Z0-9_\-]{2,32}"
            autoComplete="username"
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
          <span>Local code</span>
          <input
            required
            data-clean=""
            name="password"
            type="password"
            autoComplete="off"
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <p className="text-[12.5px] text-[#64748B] leading-relaxed">
          Use the temporary code printed by <span className="font-mono text-[#334155]">npm run dev:local</span>.
          This login works only on this computer.
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-[8px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <AdminButton type="submit" variant="primary" size="lg" loading={busy} className="w-full">
          Sign in
        </AdminButton>
      </form>
    </main>
  );
}

export const AdminGate = AdminAuthScreen;
