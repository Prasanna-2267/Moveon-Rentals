import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AdminButton } from './ui/AdminButton';

export function AdminPagination({
  page,
  count,
  pageSize = 15,
  onPageChange,
}: {
  page: number;
  count: number;
  pageSize?: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (count <= pageSize) return null;
  const start = page * pageSize + 1;
  const end = Math.min(count, (page + 1) * pageSize);

  return (
    <div className="mvm-admin-clean flex items-center justify-between gap-3 flex-wrap pt-4 border-t border-[#E2E8F0]">
      <p className="text-[12.5px] text-[#64748B] tabular-nums">
        Showing <span className="font-semibold text-[#0F172A]">{start}–{end}</span> of{' '}
        <span className="font-semibold text-[#0F172A]">{count}</span>
      </p>
      <div className="flex items-center gap-2">
        <AdminButton
          variant="secondary"
          size="sm"
          disabled={!page}
          onClick={() => onPageChange(page - 1)}
          icon={<ChevronLeft className="w-4 h-4" />}
        >
          Previous
        </AdminButton>
        <AdminButton
          variant="secondary"
          size="sm"
          disabled={(page + 1) * pageSize >= count}
          onClick={() => onPageChange(page + 1)}
          iconRight={<ChevronRight className="w-4 h-4" />}
        >
          Next
        </AdminButton>
      </div>
    </div>
  );
}
