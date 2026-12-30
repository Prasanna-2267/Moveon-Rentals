import { formatStatusLabel, getStatusTone, type StatusTone } from './adminUi';
import { ADMIN_RADII } from './ui/tokens';

const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  danger: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
  info: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  neutral: 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  success: 'bg-[#10B981]',
  warning: 'bg-[#F59E0B]',
  danger: 'bg-[#F43F5E]',
  info: 'bg-[#1D4ED8]',
  neutral: 'bg-[#94A3B8]',
};

export function StatusBadge({
  status,
  label,
  pulse = false,
  className = '',
}: {
  status: unknown;
  label?: string;
  pulse?: boolean;
  className?: string;
}) {
  const raw = String(status ?? '');
  const tone = getStatusTone(raw);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 ${ADMIN_RADII.tag} border text-[11.5px] font-medium whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]} ${
          pulse ? 'animate-pulse' : ''
        }`}
        aria-hidden="true"
      />
      <span>{label ?? formatStatusLabel(raw)}</span>
    </span>
  );
}
