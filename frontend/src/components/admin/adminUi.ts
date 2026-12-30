import { human, money } from '../../services/admin';
import { show, type Item } from '../../services/operations';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const STATUS_TONES: Record<string, StatusTone> = {
  published: 'success',
  approved: 'success',
  confirmed: 'success',
  active: 'success',
  completed: 'success',
  converted: 'success',
  availability_confirmed: 'success',
  verified: 'success',
  received: 'success',
  paid: 'success',

  submitted: 'warning',
  under_review: 'info',
  more_info_required: 'warning',
  needs_information: 'warning',
  awaiting_confirmation: 'warning',
  awaiting_owner_response: 'warning',
  pending: 'warning',
  pending_payout: 'warning',
  awaiting_customer_payment: 'warning',
  settled: 'success',
  processing: 'info',
  on_hold: 'warning',
  new: 'info',
  contacted: 'info',
  tentative: 'warning',

  rejected: 'danger',
  cancelled: 'danger',
  failed: 'danger',
  restricted: 'danger',
  overdue: 'danger',

  draft: 'neutral',
  inactive: 'neutral',
  archived: 'neutral',
  closed: 'neutral',
};

export function getStatusTone(status: string): StatusTone {
  const normalized = status.trim().toLowerCase().replace(/\s+/g, '_');
  return STATUS_TONES[normalized] ?? 'neutral';
}

export function formatShortDate(value: unknown): string {
  if (!value) return '—';
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    return new Date(str).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
  }
  return str;
}

export function formatMetricValue(m: { value: string; total: number }): string {
  if (m.value === '%') return `${m.total}%`;
  if (m.value === 'hours') return `${m.total} h`;
  if (m.value && m.value !== 'days') return money(m.total);
  return m.total.toLocaleString('en-IN');
}

export function getMetricIcon(label: string): string {
  const l = label.toLowerCase();
  if (l.includes('revenue') || l.includes('commission') || l.includes('payout') || l.includes('deposit') || l.includes('payment') || l.includes('collected'))
    return 'payments';
  if (l.includes('booking')) return 'event_note';
  if (l.includes('enquir')) return 'forum';
  if (l.includes('vehicle') || l.includes('fleet') || l.includes('listing') || l.includes('publish'))
    return 'local_shipping';
  if (l.includes('owner')) return 'badge';
  if (l.includes('customer')) return 'group';
  if (l.includes('response') || l.includes('time') || l.includes('hour')) return 'schedule';
  if (l.includes('rate') || l.includes('conversion') || l.includes('%')) return 'trending_up';
  if (l.includes('pending') || l.includes('review') || l.includes('correction')) return 'pending_actions';
  return 'insights';
}

export function formatRowSummary(r: Item): string {
  const parts = [
    r.title,
    r.name,
    r.full_name,
    r.customer,
    r.owner_name,
    r.city,
    r.listing_title,
  ]
    .filter(Boolean)
    .map(String);
  return Array.from(new Set(parts)).join(' · ') || '—';
}

export function formatPricesSummary(prices: unknown): string {
  if (!prices) return '—';
  return show('prices', prices);
}

export function formatStatusLabel(status: unknown): string {
  if (status == null || status === '') return '—';
  return human(String(status));
}
