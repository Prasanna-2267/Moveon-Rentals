import { useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { loadRentalAgreement } from '../services/demoCheckout';

export function RentalAgreementButton({ email, reference }: { email: string; reference: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const opening = useRef(false);

  async function open() {
    if (opening.current) return;
    setError('');
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      setError('Allow pop-ups to open the agreement.');
      return;
    }
    tab.opener = null;
    opening.current = true;
    setBusy(true);
    try {
      const file = await loadRentalAgreement(email, reference);
      if (tab.closed) return;
      const url = URL.createObjectURL(file);
      tab.location.replace(url);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      tab.close();
      setError(error instanceof Error ? error.message : 'Unable to open the rental agreement.');
    } finally {
      opening.current = false;
      setBusy(false);
    }
  }

  return <div className="min-w-0">
    <button type="button" onClick={() => void open()} disabled={busy}
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline disabled:opacity-60"
      aria-label={'View agreement for ' + reference}>
      <FileText size={15} aria-hidden="true" />{busy ? 'Opening agreement…' : 'View agreement'}
    </button>
    {error && <p role="alert" className="mt-1 text-xs text-rose-700">{error}</p>}
  </div>;
}
