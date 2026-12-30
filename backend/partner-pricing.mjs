import { ensure } from './errors.mjs';
import { calculatePrice } from '../shared/pricing.ts';
import { parsePaise } from '../shared/listingValidation.ts';

export async function requestPrice(db, ownerIds, listingId, body) {
  return db.transaction(async (tx) => {
    const { rows: [listing] } = await tx.query("SELECT * FROM moveon.listings WHERE id=$1 AND owner_id=ANY($2::uuid[]) AND deleted_at IS NULL AND status IN ('published','approved','inactive') FOR UPDATE", [listingId, ownerIds]);
    ensure(listing, 404, 'Vehicle not found.');
    const value = typeof body.amount === 'string' ? parsePaise(body.amount) : null;
    ensure(value > 0 && Number.isSafeInteger(value), 422, 'Enter a valid price greater than zero.');
    const { rows: [rate] } = await tx.query('SELECT owner_paise FROM moveon.rates WHERE listing_id=$1 AND period=$2', [listingId, body.period]);
    ensure(rate, 422, 'Choose an existing rental type.');
    ensure(value !== Number(rate.owner_paise), 422, 'Enter a different price.');
    const pending = await tx.query("SELECT 1 FROM moveon.price_requests WHERE listing_id=$1 AND period=$2 AND status='pending'", [listingId, body.period]);
    ensure(!pending.rows.length, 409, 'This rental type already has a request awaiting review.');
    await tx.query('INSERT INTO moveon.price_requests(listing_id,owner_id,period,amount_paise,previous_paise) VALUES($1,$2,$3,$4,$5)', [listingId, listing.owner_id, body.period, value, rate.owner_paise]);
    await tx.query("INSERT INTO moveon.activity(admin,section,record,action,reason) VALUES($1,'listings',$2,'Price change requested',$3)", ['partner:' + listing.owner_id, listingId, body.period + ' owner price change requested']);
    return {};
  });
}
export async function reviewPrice(db, admin, listingId, body) {
  return db.transaction(async (tx) => {
    const { rows: [listing] } = await tx.query('SELECT * FROM moveon.listings WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [listingId]);
    ensure(listing, 404);
    const { rows: [request] } = await tx.query("SELECT * FROM moveon.price_requests WHERE id=$1 AND listing_id=$2 AND status='pending' FOR UPDATE", [body.id, listingId]);
    ensure(request, 409, 'This request has already been reviewed.');
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    ensure(['approved','rejected'].includes(body.status) && reason.length <= 500 && (body.status !== 'rejected' || reason), 422, 'Give a reason for rejecting this request.');
    if (body.status === 'approved') {
      ensure(['published','approved','inactive'].includes(listing.status), 409, 'This listing cannot accept pricing updates in its current status.');
      const { rows: [rate] } = await tx.query('SELECT * FROM moveon.rates WHERE listing_id=$1 AND period=$2 FOR UPDATE', [listingId, request.period]);
      ensure(rate && Number(rate.owner_paise) === Number(request.previous_paise), 409, 'The owner rate changed. Reject this request and ask for a fresh request.');
      const value = calculatePrice(Number(request.amount_paise), body.type, body.commission);
      ensure(value && value.final >= Number(request.amount_paise), 422, 'Enter a valid commission.');
      await tx.query('UPDATE moveon.rates SET owner_paise=$3,customer_paise=$4,commission_type=$5,commission_value=$6,quote_required=false,needs_recheck=false WHERE listing_id=$1 AND period=$2', [listingId, request.period, request.amount_paise, value.final, body.type, body.type === 'fixed' ? value.units : body.commission]);
      // The existing owner-rate trigger deliberately retains public pricing on its first update.
      // Apply the approved customer price separately within the same locked transaction.
      await tx.query('UPDATE moveon.rates SET customer_paise=$3,quote_required=false,needs_recheck=false WHERE listing_id=$1 AND period=$2', [listingId, request.period, value.final]);
      await tx.query('UPDATE moveon.listings SET revision=revision+1,updated_at=now() WHERE id=$1', [listingId]);
    }
    await tx.query('UPDATE moveon.price_requests SET status=$2,reason=$3,reviewed_at=now() WHERE id=$1', [request.id, body.status, reason || null]);
    await tx.query("INSERT INTO moveon.activity(admin,section,record,action,reason) VALUES($1,'listings',$2,$3,$4)", [admin, listingId, 'Price change ' + body.status, reason || null]);
    return {};
  });
}
