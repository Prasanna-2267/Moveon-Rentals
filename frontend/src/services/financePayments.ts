import { admin } from './admin';

export type PaymentEntity = 'customer_id' | 'owner_id' | 'listing_id';
export type PaymentKind = 'owner_remittance' | 'payout';

export interface PaymentBooking extends Record<PaymentEntity, string> {
  id: string;
  revision: number;
  reference: string;
  city: string;
  title: string;
  customer: string;
  owner_name: string;
  status: string;
  balance: number;
  payable: number;
  ownerReceivable: number;
  eligible: boolean;
  collectorReview: boolean;
}

export function paymentBookings(city: string) {
  const query = new URLSearchParams({ paymentChoices: '1', city });
  return admin<PaymentBooking[]>('ops/finance?' + query);
}

export function recordPayment(booking: PaymentBooking, input: {
  key: string;
  kind: PaymentKind;
  amount: string;
  date: string;
  method: string;
  transaction: string;
  reason: string;
}) {
  const payout = input.kind === 'payout';
  return admin<{ id: string; reference?: string }>('ops/finance', {
    ...input,
    action: 'finance',
    id: booking.id,
    revision: booking.revision,
    status: payout ? 'paid' : 'received',
    payer: payout ? 'Moveon' : booking.owner_name,
    recipient: payout ? booking.owner_name : 'Moveon',
  });
}
