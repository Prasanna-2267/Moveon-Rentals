import { ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PartnerApplication } from '../../services/partner';
import { formatShortDate, formatStatusLabel } from '../admin/adminUi';
import { StatusBadge } from '../admin/StatusBadge';
import { AdminCard } from '../admin/ui/AdminCard';

export function PartnerReviewHistory({ history }: Pick<PartnerApplication, 'history'>) {
  return <ol className="ml-1 mt-2 grid gap-2 border-l border-slate-200 pl-3 text-sm">
    {history.map((event) => (
      <li key={event.id} className="min-w-0 text-slate-700">
        <span className="font-medium">{event.status === 'under_review' ? 'Review started' : formatStatusLabel(event.status)}</span>
        <span className="ml-2 text-xs text-slate-500">{formatShortDate(event.time.slice(0, 10))}</span>
        {event.reason && <p className="mt-0.5 whitespace-pre-wrap break-words text-xs">{event.reason}</p>}
      </li>
    ))}
  </ol>;
}

export function PartnerApplications({ applications }: { applications: PartnerApplication[] }) {
  return <AdminCard title="Listing applications" icon={<ClipboardList size={17} />} padding="none"
    actions={<Link to="/list-vehicle" className="text-sm font-semibold text-blue-700 hover:underline">List a vehicle</Link>}>
    {applications.length ? <ul className="divide-y divide-slate-200">
      {applications.map(({ id, reference, title, city, status, history }) => (
        <li key={id} className="px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold text-slate-900">{title}</p>
              <p className="mt-1 text-xs text-slate-600">{reference} · {city}</p>
            </div>
            <StatusBadge status={status} />
          </div>
          {history[0]?.reason && (
            <p className="mt-3 break-words rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
              <strong>{status === 'rejected' ? 'Rejection reason' : 'Moveon requested more information'}</strong>
              <span className="mt-1 block whitespace-pre-wrap">{history[0].reason}</span>
            </p>
          )}
          {history.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-semibold text-blue-700">Review history</summary>
              <PartnerReviewHistory history={history} />
            </details>
          )}
        </li>
      ))}
    </ul> : <p className="px-4 py-6 text-sm text-slate-600">There are no listing applications for this email.</p>}
  </AdminCard>;
}
