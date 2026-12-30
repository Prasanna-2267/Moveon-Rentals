import type { CSSProperties, ReactNode, Ref } from 'react';
import { ADMIN_RADII, ADMIN_SURFACE_CARD } from './tokens';

export interface AdminCardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  noHeaderBorder?: boolean;
  ariaLabel?: string;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  cardRef?: Ref<HTMLElement>;
  style?: CSSProperties;
  children: ReactNode;
}

const PADDING_MAP: Record<NonNullable<AdminCardProps['padding']>, string> = {
  none: '',
  sm: 'p-3.5 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export function AdminCard({
  title,
  subtitle,
  icon,
  badge,
  actions,
  footer,
  padding = 'md',
  noHeaderBorder = false,
  ariaLabel,
  className = '',
  headerClassName = '',
  bodyClassName = '',
  cardRef,
  style,
  children,
}: AdminCardProps) {
  const hasHeader = Boolean(title || subtitle || icon || badge || actions);

  return (
    <section
      ref={cardRef}
      style={style}
      aria-label={ariaLabel}
      className={`${ADMIN_SURFACE_CARD} overflow-hidden ${className}`}
    >
      {hasHeader && (
        <div
          className={`shrink-0 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 flex-wrap ${
            noHeaderBorder ? '' : 'border-b border-[#E2E8F0]'
          } ${headerClassName}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <span
                className={`w-8 h-8 ${ADMIN_RADII.control} bg-[#EFF6FF] border border-[#DBEAFE] text-[#1D4ED8] inline-flex items-center justify-center shrink-0`}
                aria-hidden="true"
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {title && (
                <h3 className="text-[15px] font-semibold text-[#0F172A] tracking-[-0.01em] leading-snug truncate">
                  {title}
                </h3>
              )}
              {subtitle && <p className="text-[12.5px] text-[#64748B] truncate mt-0.5">{subtitle}</p>}
            </div>
          </div>

          {(badge || actions) && (
            <div className="flex items-center gap-2.5 flex-wrap ml-auto">
              {badge}
              {actions}
            </div>
          )}
        </div>
      )}

      <div className={`${PADDING_MAP[padding]} ${bodyClassName}`}>{children}</div>

      {footer && <div className="px-4 sm:px-5 pb-4 pt-0 bg-white">{footer}</div>}
    </section>
  );
}
