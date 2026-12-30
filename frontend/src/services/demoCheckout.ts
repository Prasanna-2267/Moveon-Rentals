import type { RentalPeriod } from '../../../shared/rentalPricing';
import type { BookingCancellation } from './bookingCancellation';

export interface CheckoutDates {
  vehicleId: string;
  start: string;
  end: string;
  period: RentalPeriod;
}

export interface DemoProfile {
  name: string;
  email: string;
  phone: string;
}

export interface CheckoutSummary {
  dates: CheckoutDates;
  vehicle: { title: string; city: string; type: string; photo?: string };
  rental: number | null;
  deposit: number;
  total: number | null;
}

export interface DemoRental {
  reference: string;
  summary: CheckoutSummary;
  paidAt: string;
  status: string;
  handedOverAt?: string | null;
  returnedAt?: string | null;
  pendingExtension?: { end: string; amount: number; url: string; expiresAt: string } | null;
  agreement?: { uploadedAt: string } | null;
  cancellation?: BookingCancellation & { fee: number; refunded: number; refundPending: number; balanceDue: number };
}

const profileKey = 'moveon-test-customer-session';
const checkoutKey = 'moveon-checkout-token:';

export function readDemoProfile(): DemoProfile | null {
  try {
    const data = JSON.parse(sessionStorage.getItem(profileKey) ?? 'null');
    return data && typeof data.name === 'string' && typeof data.email === 'string' &&
      typeof data.phone === 'string' ? data : null;
  } catch {
    return null;
  }
}

export function saveDemoProfile(profile: DemoProfile) {
  sessionStorage.setItem(profileKey, JSON.stringify(profile));
}

export function clearDemoProfile() {
  sessionStorage.removeItem(profileKey);
}

function checkoutToken(email: string) {
  const key = checkoutKey + email.toLowerCase();
  const previous = sessionStorage.getItem(key);
  if (previous) return previous;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(key, token);
  return token;
}

async function checkoutRequest<T>(path: string, body?: unknown, email?: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/checkout/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    cache: 'no-store',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(email ? { Authorization: 'Bearer ' + checkoutToken(email) } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || 'Unable to reach rental checkout. Please try again.');
  }
  return response.json();
}

export function checkCheckoutAvailability(dates: CheckoutDates) {
  return checkoutRequest<CheckoutSummary>('availability', dates);
}

export function loadBlockedDates(vehicleId: string, signal?: AbortSignal) {
  return checkoutRequest<{ days: string[]; overdue: boolean; bufferDays: number }>(
    'blocked/' + encodeURIComponent(vehicleId), undefined, undefined, signal,
  );
}

export function confirmTestCheckout(profile: DemoProfile, summary: CheckoutSummary, key: string) {
  return checkoutRequest<DemoRental>('test-payment', { dates: summary.dates, total: summary.total, contact: profile, key }, profile.email);
}

export function loadDemoRentals(email: string, signal?: AbortSignal) {
  return checkoutRequest<DemoRental[]>('rentals', undefined, email, signal);
}

interface ExtensionQuote {
  revision: number;
  end: string;
  currentRent: number;
  newRent: number;
  amount: number;
}

export function quoteRentalExtension(email: string, reference: string, end: string) {
  return checkoutRequest<ExtensionQuote>('rentals/' + encodeURIComponent(reference) + '/extension/quote', { end }, email);
}

export function startRentalExtension(email: string, reference: string, quote: ExtensionQuote) {
  return checkoutRequest<DemoRental>('rentals/' + encodeURIComponent(reference) + '/extension/pay', {
    end: quote.end, amount: quote.amount, revision: quote.revision,
  }, email);
}

export async function loadRentalAgreement(email: string, reference: string) {
  const response = await fetch('/api/checkout/rentals/' + encodeURIComponent(reference) + '/agreement', {
    cache: 'no-store', headers: { Authorization: 'Bearer ' + checkoutToken(email) },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || 'Unable to open the rental agreement.');
  }
  const document = await response.blob();
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(document.type)) {
    throw new Error('This agreement could not be opened.');
  }
  return document;
}

export function demoReceiptPath(reference: string) {
  return '/checkout/demo/confirmation?ref=' + encodeURIComponent(reference);
}

export function checkoutVehiclePath({ vehicleId }: CheckoutDates) {
  return '/vehicles/' + encodeURIComponent(vehicleId);
}

export function checkoutDateLabel(value: string) {
  return new Date(value + 'T00:00:00Z').toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

export const checkoutButtonClass = 'inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50';
