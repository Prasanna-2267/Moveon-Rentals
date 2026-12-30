import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { adminButtonClass, type AdminButtonSize, type AdminButtonVariant } from './tokens';

export interface AdminButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AdminButtonVariant;
  size?: AdminButtonSize;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
}

export function AdminButton({
  variant = 'secondary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}: AdminButtonProps) {
  return (
    <button
      type={type}
      data-clean=""
      disabled={disabled || loading}
      className={adminButtonClass(variant, size, className)}
      {...rest}
    >
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
      ) : icon ? (
        <span className="inline-flex items-center shrink-0" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children != null && <span>{children}</span>}
      {iconRight && !loading && (
        <span className="inline-flex items-center shrink-0" aria-hidden="true">
          {iconRight}
        </span>
      )}
    </button>
  );
}
