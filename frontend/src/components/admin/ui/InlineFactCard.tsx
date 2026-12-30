import { useEffect, useRef, type ReactNode } from 'react';
import { Pencil, X } from 'lucide-react';
import { AdminButton } from './AdminButton';

export interface InlineFactCardProps {
  title: string;
  icon?: ReactNode;
  isEditing: boolean;
  lockedHeight?: number;
  canEdit?: boolean;
  disabled?: boolean;
  className?: string;
  inset?: boolean;
  onEdit?: (height: number | undefined) => void;
  onCancel?: () => void;
  editor?: ReactNode;
  children: ReactNode;
}

/**
 * Reusable card container that supports in-place editing locked to the card's
 * pre-edit height with an internal vertical scrollbar and Escape-to-close.
 */
export function InlineFactCard({
  title,
  icon,
  isEditing,
  lockedHeight,
  canEdit = false,
  disabled = false,
  className = '',
  inset = false,
  onEdit,
  onCancel,
  editor,
  children,
}: InlineFactCardProps) {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isEditing || !onCancel) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !disabled) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditing, disabled, onCancel]);

  return (
    <section
      ref={sectionRef}
      aria-label={title}
      style={isEditing && lockedHeight ? { height: lockedHeight } : undefined}
      className={
        isEditing
          ? `min-w-0 flex flex-col overflow-hidden rounded-xl border border-[#93C5FD] bg-white px-4 py-3 shadow-sm ${className}`
          : `min-w-0 border px-4 py-3 ${inset ? 'rounded-lg border-slate-200 bg-white' : 'rounded-xl border-slate-200 bg-slate-50/60'} ${className}`
      }
    >
      <div
        className={`shrink-0 flex items-center justify-between gap-2 ${
          isEditing ? 'pb-2 border-b border-slate-200' : ''
        }`}
      >
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 min-w-0">
          {icon}
          <span className="break-words">{title}</span>
        </h3>
        {isEditing ? (
          <AdminButton
            variant="ghost"
            size="xs"
            aria-label={`Close ${title} editor`}
            disabled={disabled}
            onClick={onCancel}
            icon={<X className="h-3.5 w-3.5" />}
          />
        ) : (
          canEdit && (
            <AdminButton
              variant="ghost"
              size="xs"
              aria-label={`Edit ${title}`}
              disabled={disabled}
              onClick={() => {
                const height = sectionRef.current?.getBoundingClientRect().height;
                onEdit?.(height ? Math.round(height) : undefined);
              }}
              icon={<Pencil className="h-3.5 w-3.5" />}
            />
          )
        )}
      </div>
      {isEditing ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-3 pr-1 admin-dropdown-scroll">
          {editor}
        </div>
      ) : (
        children
      )}
    </section>
  );
}
