import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ADMIN_RADII } from './ui/tokens';
import './public-date-picker.css';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString('en-IN', { month: 'long' }),
);
const MONTHS_SHORT = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString('en-IN', { month: 'short' }),
);

function parseIsoDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function toIsoDate(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function formatDisplayDate(iso: string): string {
  const dt = parseIsoDate(iso);
  if (!dt) return '';
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function positionCalendar(anchor: HTMLElement) {
  const rect = anchor.getBoundingClientRect();
  const width = Math.min(288, window.innerWidth - 16);
  const below = window.innerHeight - rect.bottom - 14;
  const above = rect.top - 14;
  const opensAbove = below < 340 && above > below;
  return {
    width,
    left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
    top: opensAbove ? undefined : rect.bottom + 6,
    bottom: opensAbove ? window.innerHeight - rect.top + 6 : undefined,
    maxHeight: Math.max(0, opensAbove ? above : below),
  };
}

export function AdminDatePicker({
  id,
  name,
  value: controlledValue,
  defaultValue = '',
  placeholder = 'Select date',
  ariaLabel,
  allowClear = true,
  variant = 'admin',
  minDate,
  todayDate,
  isDateDisabled,
  triggerRef,
  disabled,
  invalid,
  describedBy,
  onChange,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  ariaLabel?: string;
  allowClear?: boolean;
  variant?: 'admin' | 'listing';
  minDate?: string;
  todayDate?: string;
  isDateDisabled?: (iso: string) => boolean;
  triggerRef?: Ref<HTMLButtonElement>;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onChange?: (isoDate: string) => void;
}) {
  const isControlled = controlledValue !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const value = isControlled ? controlledValue : internalValue;

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'day' | 'month' | 'year'>('day');
  const [cursor, setCursor] = useState<Date>(() => parseIsoDate(value) || new Date());
  const [yearStart, setYearStart] = useState<number>(
    () => (parseIsoDate(value) || new Date()).getFullYear() - 4,
  );
  const [position, setPosition] = useState<ReturnType<typeof positionCalendar>>();
  const [portalTarget, setPortalTarget] = useState<HTMLElement>();
  const rootRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const popupId = useId();

  useEffect(() => {
    if (!open) return;
    popupRef.current?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!rootRef.current?.contains(target) && !popupRef.current?.contains(target)) setOpen(false);
    };
    const reposition = (event: Event) => {
      if (event.target instanceof Node && popupRef.current?.contains(event.target)) return;
      const anchor = rootRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) setOpen(false);
      else setPosition(positionCalendar(anchor));
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const [localToday] = useState(() => toIsoDate(new Date()));
  const todayIso = todayDate ?? localToday;
  const canSelect = (iso: string) => (!minDate || iso >= minDate) && !isDateDisabled?.(iso);
  const listing = variant === 'listing';

  const openPicker = (el: HTMLButtonElement) => {
    if (open) {
      setOpen(false);
      return;
    }
    openerRef.current = el;
    setPortalTarget(el.closest('dialog') ?? document.body);
    setPosition(positionCalendar(rootRef.current ?? el));
    const current = parseIsoDate(value || (minDate && todayIso < minDate ? minDate : todayIso)) || new Date();
    setCursor(current);
    setYearStart(current.getFullYear() - 4);
    setView('day');
    setOpen(true);
  };

  const commitValue = (iso: string) => {
    if (!isControlled) setInternalValue(iso);
    onChange?.(iso);
  };

  const selectDate = (iso: string) => {
    if (iso && !canSelect(iso)) return;
    commitValue(iso);
    setOpen(false);
    openerRef.current?.focus({ preventScroll: true });
  };

  return (
    <div ref={rootRef} className={listing ? 'lv-calendar relative' : 'mvm-admin-clean relative'}>
      {name && <input type="hidden" name={name} value={value} />}
      <div
        data-date-control=""
        data-invalid={invalid || undefined}
        data-open={open || undefined}
        className={`h-9 w-full rounded-[8px] border bg-white flex items-center transition-colors duration-150 ${
          open
            ? 'border-[#2563EB] ring-2 ring-[#3B82F6]/25'
            : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
        }`}
      >
        <button
          id={id}
          ref={triggerRef}
          type="button"
          data-clean=""
          disabled={disabled}
          onClick={(e) => openPicker(e.currentTarget)}
          aria-label={ariaLabel ? `${ariaLabel}${value ? ': ' + formatDisplayDate(value) : ''}` : undefined}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? popupId : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className="flex-1 min-w-0 h-full bg-transparent border-0 pl-3 pr-2 text-left text-[13px] font-normal flex items-center justify-between gap-2 focus-visible:outline-none"
        >
          <span
            data-date-value={value ? 'selected' : 'placeholder'}
            className={`truncate tabular-nums ${
              value ? 'text-[#0F172A] font-medium' : 'text-[#94A3B8]'
            }`}
          >
            {value ? formatDisplayDate(value) : placeholder}
          </span>
          {!value && <Calendar className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />}
        </button>

        {value && (
          <div className="flex items-center gap-1 pr-2.5 shrink-0">
            {allowClear && <button
              type="button"
              data-clean=""
              aria-label="Clear date"
              disabled={disabled}
              onClick={() => commitValue('')}
              className="w-5 h-5 rounded-full border-0 bg-transparent inline-flex items-center justify-center text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>}
            <button
              type="button"
              data-clean=""
              aria-label="Open calendar"
              disabled={disabled}
              aria-expanded={open}
              aria-controls={open ? popupId : undefined}
              aria-haspopup="dialog"
              onClick={(e) => openPicker(e.currentTarget)}
              className="w-5 h-5 rounded-[4px] border-0 bg-transparent inline-flex items-center justify-center text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors"
            >
              <Calendar className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {open && !disabled && position && createPortal(
        <div
          ref={popupRef}
          id={popupId}
          role="dialog"
          tabIndex={-1}
          aria-label="Choose date"
          style={position}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            openerRef.current?.focus({ preventScroll: true });
          }}
          className={`${listing ? 'lv-calendar-panel' : 'mvm-admin-clean'} fixed z-[100] overflow-y-auto overscroll-contain border border-[#E2E8F0] bg-white p-3.5 shadow-lg focus:outline-none ${ADMIN_RADII.card}`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <button
              type="button"
              data-clean=""
              onClick={() =>
                setView((v) => (v === 'day' ? 'month' : v === 'month' ? 'year' : 'day'))
              }
              className="border-0 bg-transparent inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[13.5px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
            >
              <span>
                {view === 'day'
                  ? `${MONTHS[month]} ${year}`
                  : view === 'month'
                    ? String(year)
                    : `${yearStart} – ${yearStart + 11}`}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-clean=""
                aria-label="Previous"
                onClick={() => {
                  if (view === 'year') setYearStart((y) => y - 12);
                  else if (view === 'month') setCursor(new Date(year - 1, month, 1));
                  else setCursor(new Date(year, month - 1, 1));
                }}
                className="border-0 bg-transparent w-7 h-7 p-0 rounded-[8px] inline-flex items-center justify-center text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-clean=""
                aria-label="Next"
                onClick={() => {
                  if (view === 'year') setYearStart((y) => y + 12);
                  else if (view === 'month') setCursor(new Date(year + 1, month, 1));
                  else setCursor(new Date(year, month + 1, 1));
                }}
                className="border-0 bg-transparent w-7 h-7 p-0 rounded-[8px] inline-flex items-center justify-center text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Day Grid */}
          {view === 'day' && (
            <>
              <div className="grid grid-cols-7 gap-1 mb-1">
                {WEEKDAYS.map((d) => (
                  <span
                    key={d}
                    className="h-7 flex items-center justify-center text-[11px] font-semibold text-[#64748B]"
                  >
                    {d}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstWeekday }, (_, i) => (
                  <span key={`empty-${i}`} className="h-8" />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const day = i + 1;
                  const iso = toIsoDate(new Date(year, month, day));
                  const isSelected = value === iso;
                  const isToday = todayIso === iso;
                  return (
                    <button
                      key={iso}
                      type="button"
                      data-clean=""
                      disabled={!canSelect(iso)}
                      aria-label={listing ? formatDisplayDate(iso) : undefined}
                      aria-pressed={listing ? isSelected : undefined}
                      aria-current={listing && isToday ? 'date' : undefined}
                      onClick={() => selectDate(iso)}
                      className={`border-0 h-8 p-0 rounded-[8px] text-[12.5px] tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-[#1D4ED8] text-white font-semibold hover:bg-[#1E40AF]'
                          : isToday
                            ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold ring-1 ring-[#BFDBFE] hover:bg-[#DBEAFE]'
                            : 'bg-transparent text-[#334155] font-normal hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Month Grid */}
          {view === 'month' && (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {MONTHS_SHORT.map((m, idx) => {
                const isCurrent = idx === month;
                return (
                  <button
                    key={m}
                    type="button"
                    data-clean=""
                    aria-pressed={listing ? isCurrent : undefined}
                    onClick={() => {
                      setCursor(new Date(year, idx, 1));
                      setView('day');
                    }}
                    className={`border-0 h-9 p-0 rounded-[8px] text-[13px] font-medium transition-colors ${
                      isCurrent
                        ? 'bg-[#1D4ED8] text-white font-semibold hover:bg-[#1E40AF]'
                        : 'bg-transparent text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          )}

          {/* Year Grid */}
          {view === 'year' && (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {Array.from({ length: 12 }, (_, i) => {
                const y = yearStart + i;
                const isCurrent = y === year;
                return (
                  <button
                    key={y}
                    type="button"
                    data-clean=""
                    aria-pressed={listing ? isCurrent : undefined}
                    onClick={() => {
                      setCursor(new Date(y, month, 1));
                      setView('month');
                    }}
                    className={`border-0 h-9 p-0 rounded-[8px] text-[13px] font-medium tabular-nums transition-colors ${
                      isCurrent
                        ? 'bg-[#1D4ED8] text-white font-semibold hover:bg-[#1E40AF]'
                        : 'bg-transparent text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                    }`}
                  >
                    {y}
                  </button>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] flex items-center gap-2">
            {allowClear && <button
              type="button"
              data-clean=""
              onClick={() => selectDate('')}
              className="border-0 bg-transparent text-[12px] font-medium text-[#64748B] hover:text-[#0F172A] px-2.5 py-1 rounded-[8px] hover:bg-[#F8FAFC] transition-colors"
            >
              Clear
            </button>}
            <button
              type="button"
              data-clean=""
              data-date-today=""
              disabled={!canSelect(todayIso)}
              onClick={() => selectDate(todayIso)}
              className="ml-auto border-0 text-[12px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] px-3 py-1 rounded-[8px] transition-colors"
            >
              Today
            </button>
          </div>
        </div>,
        portalTarget ?? document.body,
      )}
    </div>
  );
}
