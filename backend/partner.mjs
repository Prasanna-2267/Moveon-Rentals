import { requestPrice } from './partner-pricing.mjs';
import { randomUUID } from 'node:crypto';
import { today } from '../shared/enquiries.ts';
import { uploads } from '../shared/listingValidation.ts';
import { inspectFile } from './verify-file.mjs';
import { ensure } from './errors.mjs';
import { add, amount, cancellationDetails, date, totals } from './rentals.mjs';
import { rights } from './operations.mjs';
import { partnerAuth } from './partner-auth.mjs';

const maxInvoiceBytes = 5 * 1024 * 1024;
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const bookingStatuses = ['confirmed', 'active', 'completed', 'cancelled'];
const transfers = ['payout', 'cancellation_settlement', 'owner_remittance'];
const invoiceSelect = `SELECT i.id,i.number,i.invoice_date::text AS date,i.amount_paise::float8 AS amount,
  i.status,i.review_note,i.booking_id,b.reference AS booking_reference,b.data->>'title' AS vehicle
  FROM moveon.partner_invoices i JOIN moveon.operations b ON b.id=i.booking_id`;
const applicationColumns = `l.id,l.reference,l.title,l.city,l.status,
    coalesce((SELECT json_agg(json_build_object('id',h.id,'status',h.new_status,
      'time',h.changed_at,'reason',CASE WHEN h.new_status IN ('rejected','more_info_required') THEN h.note END)
      ORDER BY h.id DESC) FROM moveon.status_history h WHERE h.listing_id=l.id),'[]'::json) AS history`;
const attachmentOwner = `applicant.account='active' AND lower(applicant.email)=lower($2)
  AND actual.account='active' AND lower(actual.email)=lower($2)`;
const attachmentRows = `FROM moveon.files f JOIN moveon.upload_sessions s ON s.id=f.session_id
  WHERE s.listing_id=l.id AND f.deleted_at IS NULL AND f.superseded_at IS NULL AND f.verified_at IS NOT NULL`;

async function rentalOwnerIds(db, email) {
  const { rows } = await db.query(`SELECT o.id FROM moveon.owners o
    WHERE lower(o.email)=lower($1) AND o.account='active' AND o.linked_to IS NULL
    AND (o.verification='verified' OR (o.verification='new' AND EXISTS (
      SELECT 1 FROM moveon.listings l WHERE l.owner_id=o.id AND l.first_published_at IS NOT NULL
    )))`, [email]);
  return rows.map(({ id }) => id);
}

async function overview(db, owner, ownerIds) {
  const { rows: applications } = await db.query(`SELECT ${applicationColumns}
    FROM moveon.listings l JOIN moveon.owners applicant ON applicant.id=coalesce(l.respondent_id,l.owner_id)
    WHERE lower(applicant.email)=lower($1) AND applicant.account='active' AND l.deleted_at IS NULL
    ORDER BY l.submitted_at DESC,l.id`, [owner.email]);
  const { rows: vehicles } = await db.query(`SELECT id,reference,title,city,category,summary,available_from::text,
    (SELECT count(*)::int FROM moveon.vehicle_visits v WHERE v.listing_id=listings.id) AS visits,
    (SELECT count(*)::int FROM moveon.operations b WHERE b.listing_id=listings.id AND b.section='bookings' AND b.status IN ('confirmed','active','completed')) AS booking_count,
    (SELECT coalesce(json_agg(json_build_object('period',r.period,'amount_paise',r.owner_paise)),'[]'::json) FROM moveon.rates r WHERE r.listing_id=listings.id) AS rates,
    (SELECT coalesce(json_agg(p ORDER BY p.created_at DESC),'[]'::json) FROM moveon.price_requests p WHERE p.listing_id=listings.id) AS price_requests
    FROM moveon.listings WHERE owner_id=ANY($1::uuid[]) AND status='published' AND deleted_at IS NULL
    ORDER BY title,id`, [ownerIds]);
  const { rows: bookings } = await db.query(`SELECT id,reference,status,listing_id,data
    FROM moveon.operations WHERE owner_id=ANY($1::uuid[]) AND section='bookings' AND status=ANY($2::text[])
    ORDER BY data->>'start' DESC,created_at DESC`, [ownerIds, bookingStatuses]);
  const { rows: entries } = await db.query(`SELECT f.id,f.booking_id,f.reference,f.status,f.data
    FROM moveon.operations f JOIN moveon.operations b ON f.booking_id=b.id
    WHERE f.section='finance' AND b.section='bookings' AND b.id=ANY($1::uuid[])
      AND f.owner_id=b.owner_id ORDER BY f.created_at DESC`, [bookings.map(({ id }) => id)]);
  const byBooking = new Map();
  for (const entry of entries) {
    if (!byBooking.has(entry.booking_id)) byBooking.set(entry.booking_id, []);
    byBooking.get(entry.booking_id).push(entry);
  }
  const bookingDetails = bookings.map((booking) => {
    const d = booking.data;
    const money = totals(booking, byBooking.get(booking.id) ?? []);
    const closed = booking.status === 'completed' || booking.status === 'cancelled';
    const remaining = money.collectorReview || !Number.isSafeInteger(money.payable) ? null : money.payable;
    const payoutStatus = !closed ? null
      : remaining === null ? 'under_review'
        : remaining === 0 ? 'settled'
          : !Number.isSafeInteger(money.balance) ? 'under_review'
            : money.balance > 0 ? 'awaiting_customer_payment'
            : money.balance < 0 || d.dispute || (booking.status === 'cancelled' && money.held) ? 'under_review'
              : 'pending_payout';
    return {
      id: booking.id, reference: booking.reference, status: booking.status, listing_id: booking.listing_id,
      vehicle: d.title, start: d.start, end: booking.status === 'completed' ? d.completed || d.end : d.end,
      period: d.period, owner_amount: Number.isSafeInteger(money.owner) ? money.owner : null,
      paid_out: money.payout, remaining, payout_ready: payoutStatus === 'pending_payout', payout_status: payoutStatus,
      cancellation: cancellationDetails(booking),
    };
  });
  const refs = new Map(bookingDetails.map((booking) => [booking.id, booking]));
  const payments = entries.filter(({ data }) => transfers.includes(data.kind)).map((entry) => ({
    id: entry.id, booking_reference: refs.get(entry.booking_id).reference, listing_id: refs.get(entry.booking_id).listing_id,
    vehicle: refs.get(entry.booking_id).vehicle, reference: entry.reference, status: entry.status,
    date: entry.data.date, kind: entry.data.kind, amount: entry.data.amount,
  }));
  const { rows: invoices } = await db.query(invoiceSelect + ' WHERE i.owner_id=ANY($1::uuid[]) ORDER BY i.created_at DESC', [ownerIds]);
  return { owner, applications, vehicles, bookings: bookingDetails, payments, invoices, today: today() };
}

async function applicationDetails(db, id, owner, ownerIds) {
  const { rows: [listing] } = await db.query(`SELECT ${applicationColumns},l.category,l.condition,l.manufacture_year,
    l.summary,l.description,l.length::text,l.width::text,l.height::text,l.dimension_unit,l.weight_kg::text,
    l.equipment,l.equipment_other,l.serving_windows,l.exclusions,l.excluded_appliances,
    l.available_from::text,to_json(l.preferred_periods) AS preferred_periods,l.submitted_at,
    (applicant.account='active' AND lower(applicant.email)=lower($2)) AS is_applicant,
    CASE WHEN actual.account='active' AND lower(actual.email)=lower($2) THEN coalesce((
      SELECT json_agg(json_build_object('period',r.period,'amount_paise',r.owner_paise) ORDER BY r.period)
      FROM moveon.rates r WHERE r.listing_id=l.id
    ),'[]'::json) ELSE '[]'::json END AS rates,
    CASE WHEN ${attachmentOwner} THEN coalesce((
      SELECT json_agg(json_build_object('id',f.id,'kind',f.kind,'display_name',f.display_name,
        'document_type',f.document_type,'cover',f.cover) ORDER BY f.kind,f.position,f.id)
      ${attachmentRows}
    ),'[]'::json) END AS files,
    CASE WHEN applicant.account='active' AND lower(applicant.email)=lower($2) THEN json_build_object(
      'name',applicant.full_name,'type',applicant.owner_type,'business',applicant.business_name,
      'mobile',applicant.mobile,'whatsapp',applicant.whatsapp,'email',applicant.email,
      'contact_preference',applicant.contact_preference,'address',applicant.address,
      'city',applicant.city,'state',applicant.state,'pin',applicant.pin
    ) END AS contact
    FROM moveon.listings l JOIN moveon.owners applicant ON applicant.id=coalesce(l.respondent_id,l.owner_id)
    JOIN moveon.owners actual ON actual.id=l.owner_id
    WHERE l.id=$1 AND l.deleted_at IS NULL AND (
      (applicant.account='active' AND lower(applicant.email)=lower($2))
      OR (l.status='published' AND l.owner_id=ANY($3::uuid[]))
    )`, [id, owner.email, ownerIds]);
  ensure(listing, 404, 'Listing application not found.');
  const { is_applicant: applicant, ...details } = listing;
  return { ...details,
    history: applicant ? details.history : details.history.map((event) => ({ ...event, reason: null })) };
}

async function listingAttachment(db, storage, res, listingId, fileId, email) {
  const { rows: [file] } = await db.query(`SELECT attachment.*
    FROM moveon.listings l
    JOIN moveon.owners applicant ON applicant.id=coalesce(l.respondent_id,l.owner_id)
    JOIN moveon.owners actual ON actual.id=l.owner_id
    JOIN LATERAL (SELECT f.kind,f.display_name,f.content_type,
      CASE WHEN f.kind='photo' THEN f.processed_key ELSE f.private_key END AS storage_key
      ${attachmentRows} AND f.id=$3
    ) attachment ON true
    WHERE l.id=$1 AND l.deleted_at IS NULL AND ${attachmentOwner}`, [listingId, email, fileId]);
  ensure(file?.storage_key, 404, 'Attachment not found.');
  const mime = file.kind === 'photo' ? 'image/jpeg' : file.content_type;
  ensure(uploads.documents.types.includes(mime), 404, 'Attachment not found.');
  const bytes = await storage.read(file.storage_key);
  const filename = encodeURIComponent(file.display_name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16));
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', "inline; filename*=UTF-8''" + filename);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return bytes;
}

async function calendar(db, ownerIds, params) {
  const vehicle = params.get('vehicle');
  const month = params.get('month');
  ensure(new RegExp('^' + uuid + '$').test(vehicle ?? ''), 422, 'Select a vehicle.');
  ensure(month === null || /^20\d{2}-(0[1-9]|1[0-2])$/.test(month), 422, 'Select a month.');
  const from = date(month ? month + '-01' : params.get('from'));
  const to = month ? add(from, 32).slice(0, 7) + '-01' : date(params.get('to'));
  ensure(to > from && to <= add(from, 31), 422, 'Select up to 31 days.');
  const { rows: [listing] } = await db.query(`SELECT available_from::text FROM moveon.listings
    WHERE id=$1 AND owner_id=ANY($2::uuid[]) AND status='published' AND deleted_at IS NULL`, [vehicle, ownerIds]);
  ensure(listing, 404, 'Published vehicle not found.');
  const { rows: days } = await db.query(`SELECT r.day::text AS day,
    CASE
      WHEN o.section='bookings' AND r.expires IS NOT NULL THEN 'payment_hold'
      WHEN o.section='bookings' AND r.day < (o.data->>'start')::date THEN 'pickup_buffer'
      WHEN o.section='bookings' AND r.day > coalesce(
        CASE WHEN o.status='completed' THEN (o.data->>'completed')::date END, (o.data->>'end')::date) THEN 'dropoff_buffer'
      ELSE o.status
    END AS status,
    CASE WHEN o.owner_id=ANY($4::uuid[]) AND o.status <> 'awaiting_confirmation' THEN o.reference END AS reference
    FROM moveon.reserved_days r JOIN moveon.operations o ON o.id=r.operation
    JOIN moveon.listings l ON l.id=r.listing_id AND l.owner_id=ANY($4::uuid[]) AND l.status='published'
    WHERE r.listing_id=$1 AND r.day >= $2::date AND r.day < $3::date AND (r.expires IS NULL OR r.expires>now())
    ORDER BY r.day`, [vehicle, from, to, ownerIds]);
  const { rows: [active] } = await db.query(`SELECT o.data->>'end' AS end_date FROM moveon.operations o
    JOIN moveon.listings l ON l.id=o.listing_id AND l.owner_id=ANY($2::uuid[]) AND l.status='published'
    WHERE o.listing_id=$1 AND o.section='bookings' AND o.status='active' AND o.data->>'end'<$3
    ORDER BY o.data->>'end' LIMIT 1`, [vehicle, ownerIds, today()]);
  const { rows: cancellations } = await db.query(`SELECT reference,data->>'start' AS start,data->>'end' AS end,
      data->>'cancelledBy' AS by FROM moveon.operations
    WHERE section='bookings' AND listing_id=$1 AND owner_id=ANY($2::uuid[]) AND status='cancelled'
    AND data->>'start'<$4 AND data->>'end'>=$3 ORDER BY data->>'start',reference`, [vehicle, ownerIds, from, to]);
  return { days, cancellations, available_from: listing.available_from, overdue_from: active ? add(active.end_date, 1) : null };
}

async function submitInvoice(db, storage, email, body) {
  const bookingId = body.booking;
  const number = typeof body.number === 'string' ? body.number.trim() : '';
  ensure(typeof bookingId === 'string' && new RegExp('^' + uuid + '$').test(bookingId), 422, 'Select a booking.');
  ensure(/^[A-Za-z0-9][A-Za-z0-9 /_.-]{0,59}$/.test(number), 422, 'Enter a valid invoice number.');
  ensure(typeof body.date === 'string', 422, 'Enter an invoice date.');
  const invoiceDate = date(body.date);
  ensure(invoiceDate <= today(), 422, 'The invoice date cannot be in the future.');
  const paise = amount(body.amount);
  ensure(paise > 0, 422, 'Enter an amount greater than zero.');
  ensure(typeof body.pdf === 'string' && body.pdf.length <= Math.ceil(maxInvoiceBytes / 3) * 4 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(body.pdf), 422, 'Upload a PDF up to 5 MB.');
  const bytes = Buffer.from(body.pdf, 'base64');
  ensure(bytes.length <= maxInvoiceBytes && bytes.toString('base64') === body.pdf, 422, 'Upload a PDF up to 5 MB.');
  await inspectFile({ kind: 'documents', mime: 'application/pdf', bytes: bytes.length }, bytes);
  const id = randomUUID();
  const key = id + '.raw';
  let stored = false;
  try {
    await db.transaction(async (tx) => {
      const ownerIds = await rentalOwnerIds(tx, email);
      const { rows: [booking] } = await tx.query(`SELECT b.status,b.owner_id FROM moveon.operations b
        JOIN moveon.owners o ON o.id=b.owner_id WHERE b.id=$1 AND b.owner_id=ANY($2::uuid[]) AND b.section='bookings'
        AND o.account='active' AND o.linked_to IS NULL AND o.verification<>'rejected' AND lower(o.email)=lower($3)
        FOR UPDATE OF b FOR SHARE OF o`, [bookingId, ownerIds, email]);
      ensure(booking, 404, 'Booking not found.');
      ensure(booking.status === 'completed', 409, 'Invoices can be submitted for completed bookings.');
      const result = await tx.query(`INSERT INTO moveon.partner_invoices(id,owner_id,booking_id,number,invoice_date,amount_paise)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`,
      [id, booking.owner_id, bookingId, number, invoiceDate, paise]);
      ensure(result.rowCount, 409, 'This booking already has an invoice under review or approved, or this invoice number is in use.');
      await storage.create(key, bytes);
      stored = true;
    });
  } catch (error) {
    if (stored) {
      try {
        if (!(await db.query('SELECT 1 FROM moveon.partner_invoices WHERE id=$1', [id])).rowCount) await storage.removePrivate(key);
      } catch (cleanup) {
        console.error('Partner invoice cleanup failed', cleanup.code ?? cleanup.name);
      }
    }
    throw error;
  }
  return { id };
}

async function invoiceFile(db, storage, res, id, ownerIds) {
  const { rows: [invoice] } = await db.query(`SELECT id FROM moveon.partner_invoices
    WHERE id=$1 AND ($2::uuid[] IS NULL OR owner_id=ANY($2::uuid[]))`, [id, ownerIds]);
  ensure(invoice, 404, 'Invoice not found.');
  const bytes = await storage.read(invoice.id + '.raw');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'attachment; filename="Moveon-invoice-' + invoice.id + '.pdf"');
  return bytes;
}

export function partnerRoutes({ db, storage, auth, readJson, limits, identity = partnerAuth() }) {
  return async (req, res) => {
    const { pathname: path, searchParams: params } = new URL(req.url, 'http://localhost');
    const { method } = req;
    if (path === '/api/partner/auth/provider' && method === 'GET') {
      return { configured: identity.configured, testConfigured: identity.testConfigured ?? false };
    }
    if (path === '/api/partner/auth/test-login' && method === 'POST') {
      ensure(identity.testConfigured, 404, 'Test sign-in is unavailable.');
      return identity.testLogin(req, res, db, await readJson(req));
    }
    if (path === '/api/partner/auth/google/start' && method === 'GET') {
      return identity.start(req, res);
    }
    if (path === '/api/partner/auth/google/callback' && method === 'GET') {
      return identity.callback(req, res, db, params);
    }
    if (path === '/api/partner/logout' && method === 'POST') return identity.logout(req, res);

    if (path.startsWith('/api/admin/partner-invoices/')) {
      const { admin } = auth.authenticate(req);
      limits?.admin(admin, method, path.slice('/api/admin/'.length));
      const permissions = await rights(async (sql, ...args) => (await db.query(sql, args)).rows, admin);
      ensure(['owners', 'finance', 'documents'].every((permission) => permissions.includes(permission)), 403);
      const match = new RegExp('^/api/admin/partner-invoices/(owner|file|review)/(' + uuid + ')$').exec(path);
      ensure(match, 404, 'Not found.');
      const [, action, id] = match;
      if (action === 'owner' && method === 'GET')
        return (await db.query(invoiceSelect + ' WHERE i.owner_id=$1 ORDER BY i.created_at DESC', [id])).rows;
      if (action === 'file' && method === 'GET') return invoiceFile(db, storage, res, id, null);
      if (action === 'review' && method === 'POST') {
        const { status, note } = await readJson(req);
        const reason = typeof note === 'string' ? note.trim() : '';
        ensure(['approved', 'rejected'].includes(status) && reason.length <= 500 && (status !== 'rejected' || reason),
          422, 'Enter a reason when returning an invoice.');
        await db.transaction(async (tx) => {
          const result = await tx.query(`UPDATE moveon.partner_invoices SET status=$2,review_note=$3,reviewed_at=now()
            WHERE id=$1 AND status='submitted'`, [id, status, reason || null]);
          ensure(result.rowCount, 409, 'This invoice is no longer awaiting review.');
          await tx.query(`INSERT INTO moveon.activity(admin,section,record,action,reason)
            SELECT $1,'owners',owner_id::text,$2,$3 FROM moveon.partner_invoices WHERE id=$4`,
          [admin, status === 'approved' ? 'Approved partner invoice' : 'Returned partner invoice', reason || null, id]);
        });
        return {};
      }
      ensure(false, 404, 'Not found.');
    }

    const owner = await identity.owner(req, db);
    const route = path.replace(new RegExp(uuid, 'g'), ':id');
    limits?.local(owner.id, 'partner:' + method + ':' + route, method === 'POST' ? 15 : 120);
    const attachment = new RegExp('^/api/partner/listings/(' + uuid + ')/attachments/(' + uuid + ')$').exec(path);
    if (attachment && method === 'GET') {
      return listingAttachment(db, storage, res, attachment[1], attachment[2], owner.email);
    }
    const ownerIds = await rentalOwnerIds(db, owner.email);
    if (path === '/api/partner/dashboard' && method === 'GET') return overview(db, owner, ownerIds);
    const listing = new RegExp('^/api/partner/listings/(' + uuid + ')$').exec(path);
    if (listing && method === 'POST') return requestPrice(db, ownerIds, listing[1], await readJson(req));
    if (listing && method === 'GET') return applicationDetails(db, listing[1], owner, ownerIds);
    if (path === '/api/partner/calendar' && method === 'GET') return calendar(db, ownerIds, params);
    if (path === '/api/partner/invoices' && method === 'POST') {
      return submitInvoice(db, storage, owner.email, await readJson(req, Math.ceil(maxInvoiceBytes / 3) * 4 + 1024));
    }
    const file = new RegExp('^/api/partner/invoices/(' + uuid + ')/file$').exec(path);
    if (file && method === 'GET') return invoiceFile(db, storage, res, file[1], ownerIds);
    ensure(false, 404, 'Not found.');
  };
}
