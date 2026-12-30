import { createHmac, timingSafeEqual } from 'node:crypto';
import { ensure, RequestError } from './errors.mjs';
import { add, create, date, rental, rentalBufferDays, reservationConflict, reserve, revision, save, totals } from './rentals.mjs';
import { today } from '../shared/enquiries.ts';
import { rentalUnits } from '../shared/rentalPricing.ts';

const awaiting = ['pending', 'draft', 'awaiting_confirmation'];
const holdUntil = (expiry) => new Date(new Date(expiry).getTime() + 5 * 60_000).toISOString();

export function razorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET);
}

async function razorpay(path, body) {
  try {
    const credentials = Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/payment_links' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Basic ' + credentials, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
      redirect: 'error',
    });
    return { ok: response.ok, data: await response.json() };
  } catch {
    return { ok: false };
  }
}

export function cancelBooking(q, body, admin, config, finance, storeEvidence, gateway = razorpay) {
  return rental(q, body, admin, config, finance, storeEvidence, null, async (bookingId) => {
    const unresolved = await q("SELECT 1 FROM moveon.booking_checkout WHERE booking_id=$1 AND status='needs_review'", bookingId);
    ensure(body.action === 'return' || !unresolved.length, 409, 'Reconcile the captured Razorpay payment before cancelling.');
    const links = await q("SELECT reference,link_id FROM moveon.booking_checkout WHERE booking_id=$1 AND status='pending' FOR UPDATE", bookingId);
    for (const link of links) {
      ensure(razorpayConfigured() || gateway !== razorpay, 503, 'Configure Razorpay before closing an outstanding payment link.');
      const path = '/' + encodeURIComponent(link.link_id);
      const closed = await gateway(path + '/cancel', {});
      const result = closed.ok ? closed : await gateway(path);
      ensure(result.ok && result.data?.id === link.link_id && ['cancelled', 'expired'].includes(result.data.status),
        409, 'The Razorpay link could not be closed. If it was paid, wait for reconciliation and reload before cancelling.');
      await q('UPDATE moveon.booking_checkout SET status=$2 WHERE reference=$1', link.reference, result.data.status);
    }
  });
}

export async function createCheckout(q, body, admin, config, gateway = razorpay, beforeLink) {
  ensure(razorpayConfigured() || gateway !== razorpay, 503, 'Razorpay is not configured.');
  const [booking] = await q("SELECT * FROM moveon.operations WHERE id=$1 AND section='bookings' FOR UPDATE", body.id);
  ensure(booking, 404, 'Booking not found.');
  ensure(booking.enquiry_id && awaiting.includes(booking.status), 409, 'Use a pending booking linked to an enquiry.');
  if (booking.data.paymentHoldUntil && Date.parse(booking.data.paymentHoldUntil) > Date.now()) {
    const [active] = await q("SELECT * FROM moveon.booking_checkout WHERE booking_id=$1 AND status='pending' AND expires_at>now()", booking.id);
    ensure(active, 409, 'The previous payment link is being reconciled. Try again after the hold expires.');
    return { id: booking.id };
  }
  revision(booking, body);
  const [unresolved] = await q("SELECT 1 FROM moveon.booking_checkout WHERE booking_id=$1 AND status='needs_review'", booking.id);
  ensure(!unresolved, 409, 'Review the previous Razorpay payment before issuing another link.');
  const expires = new Date((Math.floor(Date.now() / 1000) + 1800) * 1000).toISOString();
  const prepared = await rental(q, { ...body, action: 'confirm' }, admin, config, true, undefined, holdUntil(expires));
  const entries = await q('SELECT * FROM moveon.operations WHERE booking_id=$1', booking.id);
  const due = totals(prepared, entries);
  const rent = Math.max(0, due.balance);
  const deposit = 0;
  const amount = rent + deposit;
  ensure(Number.isSafeInteger(amount) && amount > 0 && amount <= 2147483647, 422, 'There is no payable INR balance for this payment link.');
  const reference = 'mvm' + booking.id.replaceAll('-', '') + booking.revision.toString(36);
  await beforeLink?.(booking);
  const link = await paymentLink(gateway, reference, amount, expires, 'Moveon rental ' + booking.reference);
  const linkExpiry = new Date(link.expire_by * 1000).toISOString();
  if (linkExpiry !== expires) {
    const actualHold = holdUntil(linkExpiry);
    await q('UPDATE moveon.reserved_days SET expires=$2 WHERE operation=$1', booking.id, actualHold);
    await q("UPDATE moveon.operations SET data=jsonb_set(data,'{paymentHoldUntil}',to_jsonb($2::text)) WHERE id=$1",
      booking.id, actualHold);
  }
  await q(`INSERT INTO moveon.booking_checkout (reference,booking_id,booking_revision,link_id,url,expires_at,rent_paise,deposit_paise)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, reference, booking.id, prepared.revision, link.id, link.short_url, linkExpiry, rent, deposit);
  await q("INSERT INTO moveon.activity(admin,section,record,action) VALUES($1,'bookings',$2,'Created Razorpay link')", admin, booking.id);
  return { id: booking.id };
}

async function paymentLink(gateway, reference, amount, expires, description) {
  const created = await gateway('', {
    amount, currency: 'INR', accept_partial: false, reference_id: reference,
    expire_by: Date.parse(expires) / 1000, description,
    notify: { sms: false, email: false }, reminder_enable: false,
  });
  let link = created.data;
  if (!created.ok) {
    const found = await gateway('?reference_id=' + encodeURIComponent(reference));
    link = found.ok && found.data.payment_links?.find((item) => item.reference_id === reference);
  }
  ensure(link && /^plink_[a-z0-9]+$/i.test(link.id) && /^https:\/\/(?:rzp\.io|razorpay\.com)\//i.test(link.short_url)
    && link.reference_id === reference && link.amount === amount && link.currency === 'INR' && !link.accept_partial
    && ['created', 'paid'].includes(link.status) && Number.isInteger(link.expire_by)
    && link.expire_by > Date.now() / 1000 && link.expire_by <= Date.parse(expires) / 1000,
  502, 'The Razorpay payment link could not be verified. Try again.');
  return link;
}

const extendable = ['confirmed', 'active'];

function extensionData(booking, end) {
  const original = booking.data;
  ensure(end > original.end && end >= today(), 422, 'Choose a new end date after the current end date.');
  const days = 1 + Math.round((Date.parse(end) - Date.parse(original.start)) / 86400000);
  ensure(!original.max || days <= original.max, 422, 'The extension exceeds the maximum rental duration.');
  const units = rentalUnits(days, original.period, original.monthDays || 30);
  const rent = units * original.unitPrice;
  const owner = units * original.unitOwner;
  ensure(Number.isSafeInteger(rent) && Number.isSafeInteger(owner) && rent >= original.rent && owner >= original.owner,
    422, 'The existing booking has no valid rate for an extension.');
  return { ...original, end, days, rent, owner, logisticsBufferDays: original.logisticsBufferDays ?? rentalBufferDays };
}

export async function quoteExtension(q, booking, newEnd) {
  ensure(booking, 404, 'Booking not found.');
  ensure(extendable.includes(booking.status), 409, 'Only confirmed or active rentals can be extended.');
  ensure(!booking.data.paymentHoldUntil || Date.parse(booking.data.paymentHoldUntil) <= Date.now(),
    409, 'The existing payment link is still active or being reconciled.');
  ensure(!(await q("SELECT 1 FROM moveon.booking_checkout WHERE booking_id=$1 AND status='needs_review'", booking.id)).length,
    409, 'Review the previous Razorpay payment before extending the rental.');
  const next = extensionData(booking, date(newEnd));
  const start = add(next.start, -next.logisticsBufferDays);
  const end = add(next.end, next.logisticsBufferDays);
  const conflict = await reservationConflict(q, booking.listing_id, start, end, booking.id);
  ensure(!conflict, 409, 'Unavailable. Check ' + conflict?.reference);
  const extra = next.rent - booking.data.rent;
  return { next, start, end, extra };
}

export async function createExtension(q, body, admin, gateway = razorpay, beforeLink) {
  const [booking] = await q("SELECT * FROM moveon.operations WHERE id=$1 AND section='bookings' FOR UPDATE", body.id);
  ensure(booking, 404, 'Booking not found.');
  revision(booking, body);
  await q('SELECT id FROM moveon.listings WHERE id=$1 FOR NO KEY UPDATE', booking.listing_id);
  const { next, start, end, extra } = await quoteExtension(q, booking, body.end);
  if (body.reviewedAmount !== undefined) {
    ensure(body.reviewedAmount === extra, 409, 'The extension price changed. Review it before continuing.');
  }
  if (extra === 0) {
    delete next.paymentHoldUntil;
    await reserve(q, { ...booking, data: next });
    return save(q, booking, booking.status, next);
  }
  ensure(extra <= 2147483647, 422, 'The extension amount is too large for a payment link.');
  ensure(razorpayConfigured() || gateway !== razorpay, 503, 'Configure Razorpay to collect the extension payment.');
  const expires = new Date((Math.floor(Date.now() / 1000) + 1800) * 1000).toISOString();
  const reference = 'mvm' + booking.id.replaceAll('-', '') + booking.revision.toString(36);
  await beforeLink?.(booking);
  const link = await paymentLink(gateway, reference, extra, expires, 'Moveon extension ' + booking.reference);
  const linkExpiry = new Date(link.expire_by * 1000).toISOString();
  const expiration = holdUntil(linkExpiry);
  await q('DELETE FROM moveon.reserved_days WHERE listing_id=$1 AND expires<=now()', booking.listing_id);
  await q(`INSERT INTO moveon.reserved_days(listing_id,day,operation,expires)
    SELECT $1,$2::date+i,$4,$5 FROM generate_series(0,$3::date-$2::date) i ON CONFLICT DO NOTHING`,
    booking.listing_id, start, end, booking.id, expiration);
  const prepared = await save(q, booking, booking.status, { ...booking.data, paymentHoldUntil: expiration });
  await q(`INSERT INTO moveon.booking_checkout (reference,booking_id,booking_revision,link_id,url,expires_at,rent_paise,deposit_paise,extension_end)
    VALUES($1,$2,$3,$4,$5,$6,$7,0,$8)`, reference, booking.id, prepared.revision, link.id, link.short_url, linkExpiry, extra, next.end);
  await q("INSERT INTO moveon.activity(admin,section,record,action) VALUES($1,'bookings',$2,'Created extension payment link')", admin, booking.id);
  return { id: booking.id };
}

export async function receiveRazorpay(db, bytes, signature, secret = process.env.RAZORPAY_WEBHOOK_SECRET) {
  ensure(secret, 503, 'Razorpay webhooks are not configured.');
  ensure(typeof signature === 'string' && /^[0-9a-f]{64}$/i.test(signature), 401);
  const digest = createHmac('sha256', secret).update(bytes).digest();
  ensure(timingSafeEqual(digest, Buffer.from(signature, 'hex')), 401);
  let event;
  try { event = JSON.parse(bytes); } catch { throw new RequestError(400, 'Expected JSON.'); }
  const kind = event?.event;
  if (!['payment_link.paid', 'payment_link.expired', 'payment_link.cancelled'].includes(kind)) return { received: true };
  const link = event.payload?.payment_link?.entity;
  if (typeof link?.reference_id !== 'string' || !/^mvm[0-9a-f]{32}[0-9a-z]{1,6}$/.test(link.reference_id)) return { received: true };
  ensure(link.id, 422, 'Missing Razorpay link ID.');
  return db.transaction(async (tx) => {
    const q = async (sql, ...args) => (await tx.query(sql, args)).rows;
    const [initial] = await q('SELECT booking_id FROM moveon.booking_checkout WHERE reference=$1 AND link_id=$2', link.reference_id, link.id);
    // An early webhook can arrive before link creation commits. Ask Razorpay to retry.
    if (!initial) throw new RequestError(409, 'Razorpay link has not been registered.');
    const [booking] = await q('SELECT * FROM moveon.operations WHERE id=$1 FOR UPDATE', initial.booking_id);
    const [checkout] = await q('SELECT *,extension_end::text AS extension_date FROM moveon.booking_checkout WHERE reference=$1 FOR UPDATE', link.reference_id);
    if (checkout.payment_id) return { received: true };
    const extension = checkout.extension_date;
    const isCurrent = (extension ? extendable : awaiting).includes(booking.status) && booking.revision === checkout.booking_revision;
    if (kind !== 'payment_link.paid') {
      if (checkout.status !== 'pending') return { received: true };
      await q('UPDATE moveon.booking_checkout SET status=$2 WHERE reference=$1', checkout.reference, kind.split('.')[1]);
      if (isCurrent) {
        await q('DELETE FROM moveon.reserved_days WHERE operation=$1 AND ($2::boolean = false OR expires IS NOT NULL)', booking.id, Boolean(extension));
        delete booking.data.paymentHoldUntil;
        await save(q, booking, booking.status, booking.data);
      }
      return { received: true };
    }
    const payment = event.payload?.payment?.entity;
    const expected = checkout.rent_paise + checkout.deposit_paise;
    ensure(link.status === 'paid' && link.currency === 'INR' && link.amount === expected && link.amount_paid === expected
      && payment?.status === 'captured' && /^pay_[a-z0-9]+$/i.test(payment.id) && payment.currency === 'INR'
      && payment.amount === expected && (!link.order_id || link.order_id === payment.order_id),
    422, 'Razorpay payment does not match the checkout.');
    let confirmed = isCurrent && (extension ? extension >= today() : booking.data.start >= today());
    let data = booking.data;
    if (confirmed) {
      try {
        if (extension) {
          data = extensionData(booking, extension);
          ensure(data.rent - booking.data.rent === checkout.rent_paise, 409, 'The extension price changed.');
        }
        await reserve(q, { ...booking, data });
      }
      catch (error) {
        if (!(error instanceof RequestError) || ![409, 422].includes(error.status)) throw error;
        confirmed = false;
      }
    }
    if (isCurrent) {
      if (!confirmed) await q('DELETE FROM moveon.reserved_days WHERE operation=$1 AND ($2::boolean = false OR expires IS NOT NULL)', booking.id, Boolean(extension));
      if (!confirmed) data = booking.data;
      delete data.paymentHoldUntil;
      await save(q, booking, confirmed && !extension ? 'confirmed' : booking.status, data);
    }
    for (const [kind, amount] of [['balance', checkout.rent_paise], ['deposit', checkout.deposit_paise]]) {
      if (!amount) continue;
      await create(q, 'finance', 'PAY', 'received', {
        kind, amount, city: booking.data.city, title: booking.data.title, date: today(),
        method: 'Razorpay', transaction: payment.id, payer: booking.data.customer || 'Customer', recipient: 'Moveon', collector: 'moveon',
        holder: kind === 'deposit' ? 'Moveon' : undefined, admin: 'payment:razorpay',
      }, { booking_id: booking.id, listing_id: booking.listing_id, owner_id: booking.owner_id, customer_id: booking.customer_id });
    }
    await q('UPDATE moveon.booking_checkout SET status=$2,payment_id=$3 WHERE reference=$1',
      checkout.reference, confirmed ? 'paid' : 'needs_review', payment.id);
    await q("INSERT INTO moveon.activity(admin,section,record,action) VALUES('payment:razorpay','bookings',$1,$2)",
      booking.id, confirmed ? (extension ? 'Rental extension paid and confirmed' : 'Razorpay payment confirmed') : 'Razorpay payment needs review');
    return { received: true };
  });
}
