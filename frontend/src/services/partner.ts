export interface PartnerOwner {
  id: string;
  reference: string;
  full_name: string;
  owner_type: 'individual' | 'business';
  business_name: string | null;
  business_contact: string | null;
  mobile: string;
  whatsapp: string;
  email: string;
  contact_preference: string;
  address: string;
  city: string;
  state: string;
  pin: string;
}

export interface PartnerVehicle {
  visits: number;
  booking_count: number;
  rates: { period: string; amount_paise: number | null }[];
  price_requests: { id: string; period: string; amount_paise: number; previous_paise: number; status: string; reason: string | null }[];
  id: string;
  reference: string;
  title: string;
  city: string;
  category: string;
  summary: string;
  available_from: string | null;
}

export interface PartnerApplication {
  id: string;
  reference: string;
  title: string;
  city: string;
  status: string;
  history: { id: number; status: string; time: string; reason: string | null }[];
}

export interface PartnerApplicationDetails extends PartnerApplication {
  category: string;
  condition: string;
  manufacture_year: number | null;
  summary: string;
  description: string;
  length: string;
  width: string;
  height: string;
  dimension_unit: string;
  weight_kg: string | null;
  equipment: string[];
  equipment_other: string | null;
  serving_windows: number | null;
  exclusions: boolean | null;
  excluded_appliances: string | null;
  available_from: string | null;
  preferred_periods: string[];
  submitted_at: string;
  contact: {
    name: string; type: string; business: string | null; mobile: string; whatsapp: string; email: string;
    contact_preference: string; address: string; city: string; state: string; pin: string;
  } | null;
  rates: { period: string; amount_paise: number | null }[];
  files: { id: string; kind: 'photo' | 'document'; display_name: string; document_type: string | null; cover: boolean }[] | null;
}

export interface PartnerBooking {
  id: string;
  reference: string;
  status: string;
  listing_id: string;
  vehicle: string;
  start: string;
  end: string;
  period: string;
  owner_amount: number | null;
  paid_out: number;
  remaining: number | null;
  payout_ready: boolean;
  payout_status: 'settled' | 'pending_payout' | 'awaiting_customer_payment' | 'under_review' | null;
  cancellation?: BookingCancellation | null;
}

export interface PartnerInvoice {
  id: string;
  number: string;
  date: string;
  amount: number;
  status: 'submitted' | 'approved' | 'rejected';
  review_note: string | null;
  booking_id: string;
  booking_reference: string;
  vehicle: string;
}

export interface PartnerPayment {
  id: string;
  booking_reference: string;
  listing_id: string;
  vehicle: string;
  reference: string;
  status: string;
  date: string;
  amount: number;
  kind: string;
}

export interface PartnerDashboard {
  owner: PartnerOwner;
  applications: PartnerApplication[];
  vehicles: PartnerVehicle[];
  bookings: PartnerBooking[];
  invoices: PartnerInvoice[];
  payments: PartnerPayment[];
  today: string;
}

export interface PartnerCalendarData {
  days: { day: string; status: string; reference: string | null }[];
  available_from: string | null;
  overdue_from: string | null;
  cancellations?: { reference: string; start: string; end: string; by: string | null }[];
}

export class PartnerRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function partnerRequest<T>(path: string, options: { body?: unknown; signal?: AbortSignal } = {}) {
  const { body, signal } = options;
  const response = await fetch('/api/partner/' + path, {
    cache: 'no-store',
    method: body === undefined ? 'GET' : 'POST',
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new PartnerRequestError(response.status, result?.message || 'The partner portal is unavailable. Please try again.');
  }
  return result as T;
}

export function invoicePdf(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The PDF could not be read. Select the file again.'));
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result.slice(reader.result.indexOf(',') + 1));
      else reject(new Error('The PDF could not be read. Select the file again.'));
    };
    reader.readAsDataURL(file);
  });
}
import type { BookingCancellation } from './bookingCancellation';

