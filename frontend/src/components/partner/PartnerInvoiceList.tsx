import { Download, FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PartnerInvoice } from '../../services/partner';
import { money } from '../../services/admin';
import { AdminCard } from '../admin/ui/AdminCard';
import { StatusBadge } from '../admin/StatusBadge';
import { formatShortDate } from '../admin/adminUi';
import { adminButtonClass } from '../admin/ui/tokens';

export function PartnerInvoiceList({ invoices, fileUrl, rowAction }: {
  invoices: PartnerInvoice[];
  fileUrl: (id: string) => string;
  rowAction?: (invoice: PartnerInvoice) => ReactNode;
}) {
  return <AdminCard title="Invoices" icon={<FileText size={16} />} padding="none">
    {invoices.length === 0 ? <p className="px-4 py-10 text-center text-sm text-slate-600">No invoices submitted yet.</p>
      : <ul className="divide-y divide-slate-100">
        {invoices.map((invoice) => <li key={invoice.id} className="grid gap-3 px-4 py-4 sm:px-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <div className="min-w-0 space-y-1">
            <p className="break-words text-sm font-semibold text-slate-900">{invoice.number}</p>
            <p className="break-words text-xs text-slate-600">
              {invoice.vehicle} · {invoice.booking_reference} · {formatShortDate(invoice.date)}
            </p>
            {invoice.review_note && <p className="break-words text-xs text-slate-700">{invoice.review_note}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-semibold tabular-nums text-slate-900">{money(invoice.amount)}</span>
            <StatusBadge status={invoice.status === 'submitted' ? 'pending review' : invoice.status === 'rejected' ? 'returned' : 'approved'} />
            <a data-clean="" href={fileUrl(invoice.id)} className={adminButtonClass('secondary', 'sm')}
              aria-label={'Download invoice ' + invoice.number}><Download size={14} aria-hidden="true" /> PDF</a>
            {rowAction?.(invoice)}
          </div>
        </li>)}
      </ul>}
  </AdminCard>;
}
