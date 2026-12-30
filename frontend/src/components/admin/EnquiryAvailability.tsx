import { useEffect, useState } from 'react';
import { today } from '../../../../shared/enquiries';
import { admin } from '../../services/admin';
import type { Item, ResponseData } from '../../services/operations';
import { AvailabilityCalendar } from '../AvailabilityCalendar';
import { AdminButton } from './ui/AdminButton';

export function EnquiryAvailability({ listingId, requestedDate }: { listingId: string; requestedDate?: string }) {
  const [start, setStart] = useState(() => requestedDate && Number.isFinite(Date.parse(requestedDate)) ? requestedDate : today());
  const [retry, setRetry] = useState(0);
  const end = new Date(Date.parse(start) + 6 * 86400000).toISOString().slice(0, 10);
  const query = new URLSearchParams({ listing_id: listingId, window: start, until: end }).toString();
  const [result, setResult] = useState<{ query: string; entries?: Item[]; error?: string }>();

  useEffect(() => {
    let active = true;
    admin<ResponseData>('ops/calendar?' + query).then(({ calendar }) => {
      if (active) setResult({ query, entries: calendar ?? [] });
    }).catch((error: Error) => {
      if (active) setResult({ query, error: error.message });
    });
    return () => { active = false; };
  }, [query, retry]);

  if (result?.query !== query) return <p className="text-sm text-slate-600" role="status">Loading availability…</p>;
  if (result.error) return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <p role="alert" className="text-rose-700">{result.error}</p>
      <AdminButton size="sm" onClick={() => { setResult(undefined); setRetry((count) => count + 1); }}>Retry</AdminButton>
    </div>
  );

  return <AvailabilityCalendar start={start} end={end} entries={result.entries ?? []} move={setStart} selectedVehicleId={listingId} />;
}
