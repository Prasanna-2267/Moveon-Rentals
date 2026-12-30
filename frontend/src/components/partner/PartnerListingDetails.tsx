import { useEffect, useState } from 'react';
import { ClipboardList, ExternalLink, FileText, Truck } from 'lucide-react';
import { money } from '../../services/admin';
import { useDirectory } from '../../services/directory';
import { equipmentInfo } from '../../services/equipment';
import { partnerRequest, type PartnerApplicationDetails } from '../../services/partner';
import { caption } from '../listing/model';
import { formatShortDate } from '../admin/adminUi';
import { StatusBadge } from '../admin/StatusBadge';
import { AdminBreadcrumbs } from '../admin/ui/AdminBreadcrumbs';
import { AdminCard } from '../admin/ui/AdminCard';
import { AdminDetailGrid } from '../admin/ui/AdminDetailGrid';
import { PartnerError } from './PartnerControls';
import { PartnerReviewHistory } from './PartnerApplications';

export function PartnerListingDetails({ id, onBack, onSessionLost, refreshCount }: {
  id: string;
  onBack: () => void;
  onSessionLost: () => void;
  refreshCount: number;
}) {
  const [listing, setListing] = useState<PartnerApplicationDetails>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const directory = useDirectory();

  useEffect(() => {
    const controller = new AbortController();
    void partnerRequest<PartnerApplicationDetails>('listings/' + encodeURIComponent(id), { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setListing(result);
          setError('');
        }
      }).catch((failure: Error & { status?: number }) => {
        if (controller.signal.aborted) return;
        if (failure.status === 401 || failure.status === 403) onSessionLost();
        else {
          if (failure.status === 404) setListing(undefined);
          setError(failure.message);
        }
      });
    return () => controller.abort();
  }, [id, onSessionLost, refreshCount, retry]);

  const breadcrumbs = <AdminBreadcrumbs items={[{ label: 'My vehicles', onSelect: onBack }, { label: listing?.reference ?? 'Listing details' }]} />;
  if (!listing) return <>
    {breadcrumbs}
    {error ? <PartnerError message={error} onRetry={() => setRetry((value) => value + 1)} />
      : <p role="status" className="py-6 text-sm text-slate-600">Loading listing details…</p>}
  </>;

  const { contact, files } = listing;
  const dimensions = listing.dimension_unit === 'm' ? 'm' : 'ft';
  const equipment = listing.equipment.map((key) => equipmentInfo(key, directory?.equipment).label);
  return <>
    {breadcrumbs}
    {error && <PartnerError message={error} onRetry={() => setRetry((value) => value + 1)} />}
    <AdminCard title={listing.title} subtitle={listing.reference} icon={<Truck size={17} />} badge={<StatusBadge status={listing.status} />}>
      <AdminDetailGrid columns={3} fields={[
        { label: 'Vehicle category', value: caption(listing.category) },
        { label: 'Condition', value: caption(listing.condition) },
        { label: 'Manufacturing year', value: listing.manufacture_year },
        { label: 'City', value: listing.city },
        { label: 'Submitted', value: formatShortDate(listing.submitted_at.slice(0, 10)) },
        { label: 'Dimensions', value: `${listing.length} × ${listing.width} × ${listing.height} ${dimensions}` },
        ...(listing.weight_kg ? [{ label: 'Weight', value: listing.weight_kg + ' kg' }] : []),
      ]} />
      <div className="mt-4 space-y-2 break-words text-sm text-slate-700">
        <p className="font-semibold">{listing.summary}</p>
        <p className="whitespace-pre-wrap">{listing.description}</p>
      </div>
    </AdminCard>
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <AdminCard title="Equipment" padding="sm">
        <AdminDetailGrid columns={2} fields={[
          { label: 'Included equipment', value: equipment.join(', ') || 'None selected', span: 2 },
          ...(listing.equipment_other ? [{ label: 'Other equipment', value: listing.equipment_other }] : []),
          ...(listing.serving_windows !== null ? [{ label: 'Serving windows', value: listing.serving_windows }] : []),
          ...(listing.exclusions ? [{ label: 'Excluded appliances', value: listing.excluded_appliances }] : []),
        ]} />
      </AdminCard>
      <AdminCard title="Rental terms" padding="sm">
        <AdminDetailGrid columns={2} fields={[
          { label: 'Available from', value: listing.available_from ? formatShortDate(listing.available_from) : 'Not specified' },
          { label: 'Rental types', value: listing.preferred_periods.map(caption).join(', ') || 'Not specified' },
          ...listing.rates.map(({ period, amount_paise }) => ({
            label: caption(period) + ' owner rate', value: amount_paise === null ? 'On request' : money(amount_paise),
          })),
        ]} />
      </AdminCard>
      {contact && <AdminCard title="Application contact" padding="sm">
        <AdminDetailGrid columns={2} fields={[
          { label: 'Name', value: contact.name },
          { label: 'Owner type', value: caption(contact.type) },
          ...(contact.business ? [{ label: 'Business', value: contact.business }] : []),
          { label: 'Email', value: contact.email },
          { label: 'Mobile', value: contact.mobile },
          { label: 'WhatsApp', value: contact.whatsapp },
          { label: 'Preferred contact', value: caption(contact.contact_preference) },
          { label: 'Address', value: `${contact.address}, ${contact.city}, ${contact.state} ${contact.pin}`, span: 2 },
        ]} />
      </AdminCard>}
      {files && <AdminCard title="Application attachments" icon={<FileText size={16} />} padding="sm">
        {files.length ? <ul className="divide-y divide-slate-200 text-sm text-slate-700">
          {files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
              <a href={`/api/partner/listings/${encodeURIComponent(listing.id)}/attachments/${encodeURIComponent(file.id)}`}
                target="_blank" rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-1.5 rounded-sm font-medium text-blue-700 hover:underline focus-visible:outline focus-visible:outline-blue-600">
                <span className="break-all">{file.display_name}</span>
                <ExternalLink size={13} className="shrink-0" aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              <span className="text-xs text-slate-500">{file.document_type ? caption(file.document_type) : file.cover ? 'Cover photo' : 'Photo'}</span>
            </li>
          ))}
        </ul> : <p className="text-sm text-slate-600">No attachments on file.</p>}
      </AdminCard>}
    </div>
    <AdminCard title="Review history" icon={<ClipboardList size={16} />} padding="sm">
      {listing.history.length ? <PartnerReviewHistory history={listing.history} />
        : <p className="text-sm text-slate-600">No review updates yet.</p>}
    </AdminCard>
  </>;
}
