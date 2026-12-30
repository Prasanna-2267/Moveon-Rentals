import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { ADMIN_RADII } from './ui/tokens';

export interface SelectOption {
  id: string;
  label: string;
}

function menuPosition(trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(Math.max(rect.width, 180), window.innerWidth - 16);
  const below = window.innerHeight - rect.bottom - 14;
  const above = rect.top - 14;
  const opensAbove = below < 260 && above > below;
  return {
    width,
    left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
    top: opensAbove ? undefined : rect.bottom + 6,
    bottom: opensAbove ? window.innerHeight - rect.top + 6 : undefined,
    maxHeight: Math.min(294, opensAbove ? above : below),
  };
}

export function AdminSelect({
  name,
  options,
  value: controlledValue,
  defaultValue = '',
  placeholder = 'All',
  disabled = false,
  className = '',
  ariaLabel,
  onChange,
}: {
  name?: string;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  onChange?: (nextValue: string) => void;
}) {
  const isControlled = controlledValue !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const selected = isControlled ? controlledValue : internalValue;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<ReturnType<typeof menuPosition>>();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    const reposition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) setOpen(false);
      else setPosition(menuPosition(trigger));
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);

  const showSearch = options.length > 10;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    if (open && showSearch) {
      searchRef.current?.focus();
    }
  }, [open, showSearch]);

  const activeOption = options.find((o) => String(o.id) === String(selected));

  const openMenu = (el: HTMLElement) => {
    if (disabled) return;
    setPosition(menuPosition(el));
    setQuery('');
    const idx = options.findIndex((o) => String(o.id) === String(selected));
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  const toggleOpen = (el: HTMLElement) => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    openMenu(el);
  };

  const pick = (nextId: string) => {
    if (!isControlled) setInternalValue(nextId);
    setOpen(false);
    onChange?.(nextId);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        if (triggerRef.current) openMenu(triggerRef.current);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (e.key === 'Tab') {
      if (e.target === searchRef.current) triggerRef.current?.focus();
      setOpen(false);
      return;
    }
    if (!filtered.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? filtered.length - 1 : i - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filtered.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIndex] ?? filtered[0];
      if (target) pick(target.id);
    }
  };

  const activeDescendantId =
    open && activeIndex >= 0 && filtered[activeIndex]
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  return (
    <div ref={rootRef} onKeyDown={handleKeyDown} className={`mvm-admin-clean relative ${className}`}>
      {name && <input type="hidden" name={name} value={selected} />}
      <button
        ref={triggerRef}
        type="button"
        data-clean=""
        disabled={disabled}
        onClick={(e) => toggleOpen(e.currentTarget)}
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        className={`h-9 w-full ${ADMIN_RADII.control} border bg-white px-3 text-left text-[13px] font-normal flex items-center justify-between gap-2 transition-colors duration-150 focus-visible:outline-none ${
          disabled ? 'opacity-50 cursor-not-allowed bg-[#F8FAFC]' : ''
        } ${
          open
            ? 'border-[#2563EB] ring-2 ring-[#3B82F6]/25 text-[#0F172A]'
            : 'border-[#E2E8F0] hover:border-[#CBD5E1] text-[#0F172A]'
        }`}
      >
        <span
          className={`truncate ${
            activeOption ? 'text-[#0F172A] font-medium' : 'text-[#64748B] font-normal'
          }`}
        >
          {activeOption ? activeOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#1D4ED8]' : 'text-[#64748B]'
          }`}
          aria-hidden="true"
        />
      </button>

      {open && position && createPortal(
        <div
          ref={menuRef}
          id={listboxId}
          role="listbox"
          style={position}
          className={`mvm-admin-clean moveon-dropdown-enter fixed z-[100] flex flex-col overflow-hidden ${ADMIN_RADII.card} border border-[#E2E8F0] bg-white p-1 shadow-lg`}
        >
          {showSearch && (
            <div className="shrink-0 p-1 pb-1.5 mb-1 border-b border-[#F1F5F9]">
              <div className="relative flex items-center">
                <Search
                  className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchRef}
                  type="text"
                  data-clean=""
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  aria-activedescendant={activeDescendantId}
                  placeholder="Search…"
                  className="my-0 h-8 w-full rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] pl-8 pr-2.5 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="min-h-0 max-h-60 overflow-y-auto admin-dropdown-scroll flex flex-col gap-0.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-2.5 text-[12.5px] text-[#64748B] text-center">No matches</div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = String(opt.id) === String(selected);
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={opt.id}
                    id={`${listboxId}-opt-${idx}`}
                    type="button"
                    data-clean=""
                    role="option"
                    tabIndex={-1}
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => pick(opt.id)}
                    className={`w-full shrink-0 border-0 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] leading-snug flex items-center justify-between gap-2 transition-colors duration-150 ${
                      isSelected
                        ? 'bg-[#EFF6FF] text-[#1E40AF] font-semibold hover:bg-[#DBEAFE]'
                        : isHighlighted
                          ? 'bg-[#F8FAFC] text-[#0F172A] font-normal'
                          : 'bg-transparent text-[#334155] font-normal hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
