import { useEffect, useState } from 'react';
import { loadDemoRentals, type DemoRental } from './demoCheckout';

export function useDemoRentals(email?: string) {
  const [result, setResult] = useState<{ email: string; records?: DemoRental[]; error?: string }>();
  useEffect(() => {
    if (!email) return;
    const controller = new AbortController();
    let pending = false;
    function refresh() {
      if (!email || pending || document.visibilityState === 'hidden') return;
      pending = true;
      void loadDemoRentals(email, controller.signal)
        .then((records) => { if (!controller.signal.aborted) setResult({ email, records }); })
        .catch((error: Error) => { if (!controller.signal.aborted) setResult({ email, error: error.message }); })
        .finally(() => { pending = false; });
    }
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [email]);
  return result?.email === email ? result : undefined;
}
