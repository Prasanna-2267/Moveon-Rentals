export const ADMIN_COLORS = {
  canvas: '#F5F5F7',
  surface: '#FFFFFF',
  rowSubtle: '#F8FAFC',
  primary: '#1D4ED8',
  primaryHover: '#1E40AF',
  accentText: '#1E40AF',
  tint: '#EFF6FF',
  tintStrong: '#DBEAFE',
  ring: 'rgba(37, 99, 235, 0.22)',
  navy: '#0F172A',
  body: '#334155',
  muted: '#64748B',
  border: '#E2E8F0',
  borderSubtle: '#F1F5F9',
} as const;

export const ADMIN_RADII = {
  tag: 'rounded-[6px]',
  control: 'rounded-[8px]',
  item: 'rounded-[10px]',
  card: 'rounded-[12px]',
  pill: 'rounded-full',
} as const;

export const ADMIN_SHADOWS = {
  card: 'shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
  popover: 'shadow-[0_10px_28px_-4px_rgba(15,23,42,0.12),0_4px_10px_-2px_rgba(29,78,216,0.12)]',
  drawer: 'shadow-[0_20px_44px_-8px_rgba(15,23,42,0.18)]',
} as const;

export const ADMIN_SURFACE_CARD =
  `mvm-admin-clean bg-white border border-[#E2E8F0] ${ADMIN_RADII.card} ${ADMIN_SHADOWS.card}`;

export const ADMIN_INPUT_CLASS =
  `my-0 h-9 w-full ${ADMIN_RADII.control} border border-[#E2E8F0] bg-white px-3 text-[13px] font-normal text-[#0F172A] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#3B82F6]/25 transition-colors duration-150 disabled:opacity-50 disabled:bg-[#F8FAFC]`;

export const ADMIN_TEXTAREA_CLASS =
  'my-0 w-full rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] font-normal text-[#0F172A] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#3B82F6]/25 transition-colors duration-150 disabled:opacity-50 disabled:bg-[#F8FAFC]';

export const ADMIN_LABEL_CLASS = 'text-[12px] font-medium text-[#334155]';

export const ADMIN_MONO_TAG_CLASS =
  'font-mono text-[12px] font-medium px-2 py-0.5 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] tabular-nums';

export type AdminButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type AdminButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<AdminButtonVariant, string> = {
  primary:
    'bg-[#1D4ED8] text-white border border-[#1D4ED8] hover:bg-[#1E40AF] hover:border-[#1E40AF] active:bg-[#1E40AF] shadow-[0_1px_2px_rgba(29,78,216,0.24)]',
  secondary:
    'bg-white text-[#334155] border border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#0F172A] hover:border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
  outline:
    'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] hover:bg-[#DBEAFE] hover:text-[#1E40AF] hover:border-[#93C5FD]',
  ghost:
    'bg-transparent text-[#334155] border border-transparent hover:bg-[#F1F5F9] hover:text-[#0F172A]',
  danger:
    'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] hover:bg-[#FFE4E6] hover:border-[#FDA4AF]',
};

const BUTTON_SIZES: Record<AdminButtonSize, string> = {
  xs: 'h-7 px-2.5 text-[12px] gap-1',
  sm: 'h-8 px-3 text-[12.5px] gap-1.5',
  md: 'h-9 px-3.5 text-[13px] gap-1.5',
  lg: 'h-10 px-4 text-[13.5px] gap-2',
};

export function adminButtonClass(
  variant: AdminButtonVariant = 'secondary',
  size: AdminButtonSize = 'md',
  extra = '',
): string {
  return `inline-flex items-center justify-center ${ADMIN_RADII.control} font-medium whitespace-nowrap select-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/35 disabled:opacity-45 disabled:pointer-events-none ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${extra}`.trim();
}
