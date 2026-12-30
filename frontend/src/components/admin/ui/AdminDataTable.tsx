import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

export interface AdminColumn<T> {
  key: string;
  header: ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
  headerClassName?: string;
  hideOnMobile?: boolean;
  render: (row: T, index: number) => ReactNode;
}

export interface AdminDataTableProps<T> {
  columns: AdminColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  mobileRender?: (row: T, index: number) => ReactNode;
  emptyState?: {
    icon?: ReactNode;
    title: string;
    description?: string;
    action?: ReactNode;
  };
  ariaLabel?: string;
  className?: string;
}

const ALIGN_CLASS: Record<NonNullable<AdminColumn<unknown>['align']>, string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

export function AdminDataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  rowClassName,
  mobileRender,
  emptyState,
  ariaLabel,
  className = '',
}: AdminDataTableProps<T>) {
  if (!rows.length) {
    return (
      <div className={`mvm-admin-clean p-10 sm:p-12 text-center text-[#64748B] ${className}`}>
        <div className="w-10 h-10 rounded-[10px] bg-[#EFF6FF] border border-[#DBEAFE] text-[#1D4ED8] inline-flex items-center justify-center mb-3">
          {emptyState?.icon ?? <Inbox className="w-5 h-5" aria-hidden="true" />}
        </div>
        <p className="text-[14px] font-semibold text-[#0F172A]">{emptyState?.title ?? 'No matching records'}</p>
        {emptyState?.description && (
          <p className="text-[13px] text-[#64748B] mt-1 max-w-md mx-auto">{emptyState.description}</p>
        )}
        {emptyState?.action && <div className="mt-4 flex justify-center">{emptyState.action}</div>}
      </div>
    );
  }

  return (
    <div className={`mvm-admin-clean min-w-0 ${className}`}>
      {mobileRender && (
        <div className="md:hidden divide-y divide-[#F1F5F9]">
          {rows.map((row, idx) => (
            <div
              key={rowKey(row, idx)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`p-4 transition-colors duration-150 ${
                onRowClick ? 'cursor-pointer hover:bg-[#F8FAFC]' : ''
              } ${rowClassName?.(row) ?? ''}`}
            >
              {mobileRender(row, idx)}
            </div>
          ))}
        </div>
      )}

      <div className={`${mobileRender ? 'hidden md:block' : 'block'} overflow-x-auto`}>
        <table className="w-full border-collapse text-left" aria-label={ariaLabel}>
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B] whitespace-nowrap ${
                    ALIGN_CLASS[col.align ?? 'left']
                  } ${col.hideOnMobile ? 'hidden sm:table-cell' : ''} ${col.headerClassName ?? ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9] bg-white">
            {rows.map((row, idx) => (
              <tr
                key={rowKey(row, idx)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors duration-150 ${
                  onRowClick ? 'cursor-pointer hover:bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]/70'
                } ${rowClassName?.(row) ?? ''}`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-[13px] text-[#334155] align-middle ${
                      ALIGN_CLASS[col.align ?? 'left']
                    } ${col.hideOnMobile ? 'hidden sm:table-cell' : ''} ${col.className ?? ''}`}
                  >
                    {col.render(row, idx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
