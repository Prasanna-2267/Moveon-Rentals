import { createHash } from 'node:crypto';
import { ensure, RequestError } from './errors.mjs';
import { isUuid } from './uploads.mjs';
import { add, cancellationDetails, checkVehicleDates, create, rental, rentalBufferDays, reservationConflict, save, totals } from './rentals.mjs';
import { settings } from './operations.mjs';
import { createExtension, quoteExtension } from './razorpay.mjs';
import { today } from '../shared/enquiries.ts';
import { rentalUnits } from '../shared/rentalPricing.ts';

const actor = 'payment:test-checkout';
const unavailable = 'This vehicle is unavailable for those dates, including pickup and drop-off. Choose different dates.';
const hash = (value) => createHash('sha256').update(value).digest('hex');
const query = (db) => async (sql, ...params) => (await db.query(sql, params)).rows;

function scope(headers) {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(headers.authorization ?? '')?.[1];
  ensure(token, 401, 'Sign in to view your rentals.');
  return hash(token);
}

async function rentalsFor(q, scope, reference = null) {
  const rows = await q(`SELECT b.reference,b.status,b.data, extension.extension,
    (SELECT e.created_at FROM moveon.evidence e WHERE e.operation=b.id AND e.purpose='agreement'
      ORDER BY e.created_at DESC,e.id DESC LIMIT 1) AS agreement_uploaded_at,
    CASE WHEN b.status='cancelled' THEN coalesce((SELECT json_agg(json_build_object('id',f.id,'data',f.data,'status',f.status))
      FROM moveon.operations f WHERE f.booking_id=b.id AND f.section='finance'),'[]'::json) END AS entries
    FROM moveon.operations b LEFT JOIN LATERAL (
      SELECT json_build_object('end',c.extension_end::text,'amount',c.rent_paise,'url',c.url,'expiresAt',c.expires_at) AS extension
      FROM moveon.booking_checkout c WHERE c.booking_id=b.id AND c.booking_revision=b.revision
        AND c.extension_end IS NOT NULL AND c.status='pending' AND c.expires_at>now()
      ORDER BY c.created_at DESC LIMIT 1
    ) extension ON true WHERE b.section='bookings' AND b.data->>'testCheckoutScope'=$1
    AND ($2::text IS NULL OR b.reference=$2) ORDER BY b.created_at DESC`, scope, reference);
  return rows.map((booking) => {
    const cancellation = cancellationDetails(booking);
    const { testReceipt, start, end, rent, handover, return: returned } = booking.data;
    const summary = start === testReceipt.summary.dates.start && end === testReceipt.summary.dates.end
      ? testReceipt.summary
      : { ...testReceipt.summary, dates: { ...testReceipt.summary.dates, start, end },
        rental: rent, total: rent + testReceipt.summary.deposit };
    const receipt = { ...testReceipt, summary, reference: booking.reference, status: booking.status,
      pendingExtension: booking.extension,
      handedOverAt: handover?.time ?? null, returnedAt: returned?.time ?? null,
      agreement: booking.agreement_uploaded_at ? { uploadedAt: booking.agreement_uploaded_at } : null };
    if (!cancellation) return receipt;
    const amounts = totals(booking, booking.entries);
    return { ...receipt, cancellation: {
      ...cancellation, fee: booking.data.fee ?? 0, refunded: amounts.refunds + amounts.depositRefunded,
      refundPending: amounts.rentalRefundDue + amounts.cancelledDepositHeld,
      balanceDue: Math.max(0, amounts.balance),
    } };
  });
}

export async function customerExtension(db, action, headers, reference, body, testEnabled, limits) {
  ensure(testEnabled, 503, 'My Rentals is unavailable on this server.');
  const owner = scope(headers);
  async function find(q, lock = false) {
    const [booking] = await q(`SELECT * FROM moveon.operations
      WHERE section='bookings' AND reference=$1 AND data->>'testCheckoutScope'=$2${lock ? ' FOR UPDATE' : ''}`, reference, owner);
    ensure(booking, 404, 'Booking not found.');
    return booking;
  }
  if (action === 'quote') {
    const q = query(db);
    const booking = await find(q);
    const { next, extra } = await quoteExtension(q, booking, body?.end);
    return { revision: booking.revision, end: next.end, currentRent: booking.data.rent, newRent: next.rent, amount: extra };
  }
  ensure(Number.isSafeInteger(body?.amount) && Number.isSafeInteger(body?.revision), 422, 'Review the extension price before continuing.');
  if (body.amount > 0 && process.env.RAZORPAY_KEY_ID) {
    ensure(process.env.RAZORPAY_KEY_ID.startsWith('rzp_test_'), 503, 'Use Razorpay Test Mode to extend a test rental.');
  }
  return db.transaction(async (tx) => {
    const q = query(tx);
    const booking = await find(q, true);
    const [current] = await rentalsFor(q, owner, reference);
    if (current.pendingExtension && current.pendingExtension.end === body.end
      && current.pendingExtension.amount === body.amount) return current;
    await createExtension(q, { id: booking.id, revision: body.revision, end: body.end,
      reviewedAmount: body.amount }, 'customer:self-service', undefined,
    () => limits?.shared('payment-links-customer', booking.customer_id ?? owner, 3, tx));
    const [rental] = await rentalsFor(q, owner, reference);
    return rental;
  });
}

export async function customerAgreement(db, storage, headers, reference, res, testEnabled) {
  ensure(testEnabled, 503, 'My Rentals is unavailable on this server.');
  const owner = scope(headers);
  const [file] = await query(db)(`SELECT e.mime,e.bytes,e.object_key
    FROM moveon.evidence e JOIN moveon.operations b ON b.id=e.operation
    WHERE b.section='bookings' AND b.reference=$1 AND b.data->>'testCheckoutScope'=$2 AND e.purpose='agreement'
    ORDER BY e.created_at DESC,e.id DESC LIMIT 1`, reference, owner);
  const extension = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }[file?.mime];
  ensure(extension, 404, 'Rental agreement not found.');
  const bytes = file.object_key ? await storage.readEvidence(file.object_key) : Buffer.from(file.bytes);
  res.setHeader('Content-Type', file.mime);
  res.setHeader('Content-Disposition', 'inline; filename="Moveon-Agreement-' + reference + '.' + extension + '"');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return bytes;
}

export async function customerBlockedDates(db, vehicleId) {
  ensure(isUuid(vehicleId), 422, 'Choose a valid vehicle.');
  const q = query(db);
  const [vehicle] = await q('SELECT id FROM moveon.catalogue WHERE id=$1', vehicleId);
  ensure(vehicle, 404, 'This vehicle is unavailable.');
  const [overdue] = await q(`SELECT 1 FROM moveon.operations WHERE section='bookings' AND listing_id=$1
    AND status='active' AND data->>'end'<$2 LIMIT 1`, vehicleId, today());
  const days = await q(`SELECT day::text FROM moveon.reserved_days WHERE listing_id=$1 AND day>=$2::date
    AND (expires IS NULL OR expires>now()) ORDER BY day`, vehicleId, add(today(), -rentalBufferDays));
  return { days: days.map(({ day }) => day), overdue: Boolean(overdue), bufferDays: rentalBufferDays };
}

async function quote(q, input, config) {
  const { vehicleId, start, end, period } = input ?? {};
  ensure(isUuid(vehicleId) && ['daily', 'weekly', 'monthly', 'event'].includes(period), 422, 'Choose a valid vehicle and rental period.');
  const [listing] = await q(`SELECT l.title,l.city,l.category,l.deposit_paise,l.min_duration,l.min_unit,l.max_duration,l.max_unit,
    l.available_from::text,r.customer_paise,r.quote_required,v.photos->>0 AS photo
    FROM moveon.listings l JOIN moveon.catalogue v ON v.id=l.id JOIN moveon.rates r ON r.listing_id=l.id
    WHERE l.id=$1 AND l.status='published' AND r.period=$2 AND NOT r.needs_recheck
    AND EXISTS(SELECT 1 FROM moveon.operations c WHERE c.section='locations' AND c.status='active'
      AND lower(c.data->>'name')=lower(l.city)) FOR SHARE OF l,r`, vehicleId, period);
  ensure(listing, 409, 'This vehicle or rental rate is no longer available.');
  const monthDays = Number(config.monthDays || 30);
  const { days } = checkVehicleDates({ start, end }, listing, monthDays);
  ensure(!await reservationConflict(q, vehicleId, add(start, -rentalBufferDays), add(end, rentalBufferDays)), 409, unavailable);
  const rent = listing.quote_required ? null : Number(listing.customer_paise) * rentalUnits(days, period, monthDays);
  const deposit = 0;
  ensure(rent === null || (rent > 0 && Number.isSafeInteger(rent + deposit)), 422, 'This vehicle has no payable rate.');
  return {
    dates: { vehicleId, start, end, period },
    vehicle: {
      title: listing.title, city: listing.city,
      type: ({ truck: 'Food Truck', cart: 'Food Cart', trailer: 'Food Trailer' })[listing.category] ?? listing.category,
      ...(listing.photo ? { photo: '/api/vehicles/photos/' + listing.photo } : {}),
    },
    rental: rent, deposit, total: rent === null ? null : rent + deposit,
  };
}

export async function customerCheckout(db, action, headers, body, testEnabled) {
  if (action === 'availability') {
    const q = query(db);
    return quote(q, body, await settings(q));
  }
  ensure(testEnabled, 503, 'Test checkout is unavailable on this server.');
  const owner = scope(headers);
  if (action === 'rentals') return rentalsFor(query(db), owner);

  const { key, contact, dates, total } = body;
  ensure(isUuid(key) && isUuid(dates?.vehicleId) && Number.isSafeInteger(total), 422, 'Review your booking details again.');
  ensure(typeof contact?.name === 'string' && contact.name.trim() && contact.name.length <= 120 &&
    typeof contact.email === 'string' && contact.email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email) &&
    typeof contact.phone === 'string' && /^\+[1-9]\d{7,14}$/.test(contact.phone), 422, 'Check your booking contact details.');
  const requestHash = hash(JSON.stringify([dates.vehicleId, dates.start, dates.end, dates.period, total, contact.name.trim(), contact.email, contact.phone]));
  return db.transaction(async (tx) => {
    const q = query(tx);
    await q('SELECT pg_advisory_xact_lock(764,hashtext($1))', key);
    const [previous] = await q('SELECT admin,result FROM moveon.commands WHERE id=$1', key);
    if (previous) {
      ensure(previous.admin === actor + ':' + owner && previous.result.requestHash === requestHash,
        409, 'This checkout attempt has already been used.');
      const [current] = await rentalsFor(q, owner, previous.result.receipt.reference);
      return current ?? previous.result.receipt;
    }

    // The listing lock is also used by admin booking confirmations and calendar blocks.
    await q('SELECT id FROM moveon.listings WHERE id=$1 FOR NO KEY UPDATE', dates.vehicleId);
    const config = await settings(q);
    const summary = await quote(q, dates, config);
    ensure(summary.total !== null && summary.total === total, 409, 'The price changed. Review the current price before paying.');
    let booking;
    try {
      booking = await rental(q, {
        action: 'create', listing_id: dates.vehicleId, start: dates.start, end: dates.end, period: dates.period,
        name: contact.name.trim(), phone: contact.phone, terms: 'Test checkout · simulated payment', confirmBooking: true,
      }, actor, config, false);
    } catch (error) {
      if (error instanceof RequestError && error.status === 409 && error.message.startsWith('Unavailable.')) {
        throw new RequestError(409, unavailable);
      }
      throw error;
    }
    await q('UPDATE moveon.customers SET email=$2 WHERE id=$1', booking.customer_id, contact.email);
    const receipt = { reference: booking.reference, paidAt: new Date().toISOString(), summary, status: booking.status };
    await save(q, booking, booking.status, { ...booking.data, testCheckoutScope: owner, testReceipt: receipt });
    for (const [kind, amount] of [['balance', summary.rental], ['deposit', summary.deposit]]) {
      if (!amount) continue;
      await create(q, 'finance', 'PAY', 'received', {
        kind, amount, city: summary.vehicle.city, title: summary.vehicle.title, date: today(), method: 'Simulated payment',
        transaction: 'TEST-' + booking.reference + '-' + kind, payer: 'Customer', recipient: 'Moveon', collector: 'moveon',
        holder: kind === 'deposit' ? 'Moveon' : undefined, admin: actor,
      }, { booking_id: booking.id, listing_id: booking.listing_id, owner_id: booking.owner_id, customer_id: booking.customer_id });
    }
    await q('INSERT INTO moveon.commands VALUES($1,$2,$3)', key, actor + ':' + owner, JSON.stringify({ requestHash, receipt }));
    return receipt;
  });
}
