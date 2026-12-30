import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { ADMIN_RADII, ADMIN_SURFACE_CARD } from './tokens';

export interface SegmentedTabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

export interface AdminSegmentedTabsProps {
  items: SegmentedTabItem[];
  moreItems?: SegmentedTabItem[];
  moreLabel?: string;
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  rightSlot?: ReactNode;
  className?: string;
}

export function AdminSegmentedTabs({
  items,
  moreItems = [],
  moreLabel = 'More views',
  value,
  onChange,
  ariaLabel = 'View sections',
  rightSlot,
  className = '',
}: AdminSegmentedTabsProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  const activeMoreItem = moreItems.find((m) => m.id === value);

  return (
    <div className={`mvm-admin-clean flex items-center justify-between gap-3 flex-wrap ${className}`}>
      <div
        className={`${ADMIN_SURFACE_CARD} inline-flex flex-wrap items-center gap-1 p-1 max-w-full`}
        role="tablist"
        aria-label={ariaLabel}
      >
        {items.map((item) => {
          const isSelected = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              data-clean=""
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setMoreOpen(false);
                onChange(item.id);
              }}
              className={`inline-flex items-center gap-1.5 h-8 px-3 ${ADMIN_RADII.control} text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/35 ${
                isSelected
                  ? 'bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE] font-semibold shadow-[0_1px_2px_rgba(29,78,216,0.1)]'
                  : 'bg-transparent text-[#64748B] border border-transparent hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              {item.icon && (
                <span
                  className={`inline-flex items-center shrink-0 ${
                    isSelected ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                  }`}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
              )}
              <span>{item.label}</span>
              {item.badge != null && (
                <span
                  className={`inline-flex items-center justify-center ${ADMIN_RADII.tag} px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none ${
                    isSelected ? 'bg-[#1D4ED8] text-white' : 'bg-[#F1F5F9] text-[#334155]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        {moreItems.length > 0 && (
          <div ref={moreRef} className="relative">
            <button
              type="button"
              data-clean=""
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              onClick={() => setMoreOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/35 ${
                activeMoreItem
                  ? 'bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE] font-semibold shadow-[0_1px_2px_rgba(29,78,216,0.1)]'
                  : moreOpen
                    ? 'bg-[#F8FAFC] text-[#0F172A] border border-[#E2E8F0]'
                    : 'bg-transparent text-[#64748B] border border-transparent hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              {activeMoreItem?.icon && (
                <span className="inline-flex items-center shrink-0 text-[#1D4ED8]" aria-hidden="true">
                  {activeMoreItem.icon}
                </span>
              )}
              <span>{moreLabel}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                  moreOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {moreOpen && (
              <div
                role="menu"
                aria-label={moreLabel}
                className="moveon-dropdown-enter absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 z-40 min-w-[200px] rounded-[12px] border border-[#E2E8F0] bg-white p-1 shadow-[0_10px_28px_-4px_rgba(15,23,42,0.12),0_4px_10px_-2px_rgba(29,78,216,0.12)] flex flex-col gap-0.5"
              >
                {moreItems.map((m) => {
                  const isActive = m.id === value;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-clean=""
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => {
                        setMoreOpen(false);
                        onChange(m.id);
                      }}
                      className={`w-full rounded-[8px] px-2.5 py-2 text-left text-[13px] flex items-center justify-between gap-2 transition-colors duration-150 ${
                        isActive
                          ? 'bg-[#EFF6FF] text-[#1E40AF] font-semibold'
                          : 'bg-transparent text-[#334155] font-normal hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {m.icon && (
                          <span
                            className={`inline-flex items-center shrink-0 ${
                              isActive ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                            }`}
                            aria-hidden="true"
                          >
                            {m.icon}
                          </span>
                        )}
                        <span className="truncate">{m.label}</span>
                      </span>
                      {isActive && <Check className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {rightSlot && <div className="flex items-center gap-2">{rightSlot}</div>}
    </div>
  );
}
