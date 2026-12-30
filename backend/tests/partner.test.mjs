import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { startLocal } from '../local.mjs';
import { localAdminAuth } from '../admin-auth.mjs';
import { partnerAuth } from '../partner-auth.mjs';
import { insert, ownerColumns, vehicleColumns } from '../submissions.mjs';
import { add, create } from '../rentals.mjs';
import { today } from '../../shared/enquiries.ts';
import { submission } from './fixture.mjs';
import { localStorageAdapter } from '../storage.mjs';

test('partner OAuth, owner isolation, reservation buffers, invoice review and payout tracking', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'moveon-partner-'));
  const staff = localAdminAuth();
  let sentChallenge;
  const identity = partnerAuth({
    clientId: 'partner-test',
    clientSecret: 'test-only',
    redirectUri: 'http://localhost:5174/api/partner/auth/google/callback',
    async fetchImpl(url, options) {
      if (url.includes('/token')) {
        const verifier = options.body.get('code_verifier');
        assert.equal(createHash('sha256').update(verifier).digest('base64url'), sentChallenge);
        return Response.json({ access_token: options.body.get('code') });
      }
      const account = options.headers.Authorization.slice(7);
      return Response.json({ email: account + '@gmail.com', sub: account, email_verified: account !== 'unverified' });
    },
  });
  const app = await startLocal(dir, undefined, staff, { partnerIdentity: identity });
  try {
    const q = async (sql, ...params) => (await app.db.query(sql, params)).rows;
    async function seed(email, title, verification = 'verified', publish = true) {
      const data = submission();
      return app.db.transaction(async (tx) => {
        const owner = await insert(tx, 'owners', [...ownerColumns, 'verification'], { ...data.owner, email, verification });
        const listing = await insert(tx, 'listings', ['owner_id', 'idempotency_key', ...vehicleColumns], {
          ...data.vehicle, owner_id: owner.id, idempotency_key: randomUUID(), title,
        });
        await tx.query(`INSERT INTO moveon.rates(listing_id,period,owner_paise,customer_paise,commission_type,commission_value,needs_recheck)
          VALUES($1,'daily',100000,110000,'percent',10,false)`, [listing.id]);
        for (const kind of Object.keys(data.consents)) {
          await tx.query("INSERT INTO moveon.consents(listing_id,kind,policy_version) VALUES($1,$2,'test-v1')", [listing.id, kind]);
        }
        for (const status of publish ? ['under_review', 'approved', 'published'] : []) {
          await tx.query('SELECT moveon.transition($1,$2,$3)', [listing.id, status, 'local:review']);
        }
        return { owner, listing };
      });
    }
    const first = await seed('first@gmail.com', 'First truck');
    const second = await seed('second@gmail.com', 'Other truck');
    const published = await seed('first@gmail.com', 'Published application truck', 'new');
    const publishedOnly = await seed('publishedonly@gmail.com', 'Published without separate owner approval', 'new');
    const pending = await seed('pending@gmail.com', 'Awaiting review', 'new', false);
    await seed('pending@gmail.com', 'Second application', 'new', false);
    const [upload] = await q(`INSERT INTO moveon.upload_sessions(token_hash,expires_at,listing_id)
      VALUES($1,now()+interval '1 hour',$2) RETURNING id`, createHash('sha256').update(randomUUID()).digest(), pending.listing.id);
    const storage = await localStorageAdapter(join(dir, '.storage'));
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const evidence = Buffer.from(await pdf.save());
    const image = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
    const pdfKey = randomUUID() + '.raw';
    const photoKey = randomUUID() + '.raw';
    const processedKey = randomUUID() + '.jpg';
    await Promise.all([storage.create(pdfKey, evidence), storage.create(processedKey, image)]);
    const [documentFile] = await q(`INSERT INTO moveon.files(session_id,private_key,display_name,kind,
      content_type,byte_count,verified_at,document_type) VALUES($1,$2,'Permit report.pdf','document',
      'application/pdf',$3,now(),'permit') RETURNING id`, upload.id, pdfKey, evidence.length);
    const [photoFile] = await q(`INSERT INTO moveon.files(session_id,private_key,display_name,kind,
      content_type,byte_count,verified_at,processed_key,position,cover) VALUES($1,$2,'Truck.png','photo',
      'image/jpeg',$3,now(),$4,0,true) RETURNING id`, upload.id, photoKey, image.length, processedKey);

    const [customer] = await q("INSERT INTO moveon.customers(name,phone,city) VALUES('Private Customer','+919001230001','Chennai') RETURNING id");
    const bookingData = { title: 'First truck', city: 'Chennai', rent: 110000, owner: 100000, tax: 0, advance: 0, deposit: 0,
      start: today(), end: today(), completed: today(), period: 'daily', customerName: 'Private Customer' };
    const booking = await create(q, 'bookings', 'BKG', 'completed', bookingData,
      { owner_id: first.owner.id, listing_id: first.listing.id, customer_id: customer.id });
    const unpaidOnPublished = await create(q, 'bookings', 'BKG', 'completed', { ...bookingData, title: 'Published application truck' },
      { owner_id: published.owner.id, listing_id: published.listing.id });
    const foreign = await create(q, 'bookings', 'BKG', 'completed', { ...bookingData, title: 'Other truck' },
      { owner_id: second.owner.id, listing_id: second.listing.id });
    const reserved = await create(q, 'bookings', 'BKG', 'confirmed', {
      ...bookingData, start: add(today(), 4), end: add(today(), 5),
    }, { owner_id: first.owner.id, listing_id: first.listing.id });
    await q('INSERT INTO moveon.reserved_days(listing_id,day,operation) VALUES($1,$2,$3),($1,$4,$3),($1,$5,$3)',
      first.listing.id, add(today(), 1), reserved.id, add(today(), 4), add(today(), 7));
    await create(q, 'finance', 'OUT', 'paid', { kind: 'payout', amount: 25000, date: today(), transaction: 'private transfer' },
      { owner_id: first.owner.id, listing_id: first.listing.id, booking_id: booking.id });
    await create(q, 'finance', 'PAY', 'received', { kind: 'balance', amount: 110000, date: today(), collector: 'moveon' },
      { owner_id: first.owner.id, listing_id: first.listing.id, booking_id: booking.id });

    function call(path, { cookie, body, method = body ? 'POST' : 'GET' } = {}) {
      return fetch(app.origin + path, {
        method, redirect: 'manual', body: body ? JSON.stringify(body) : undefined,
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      });
    }
    const cookieOf = (response, name) => response.headers.getSetCookie().find((value) => value.startsWith(name + '='))?.split(';')[0];
    async function oauth(account, expected = true) {
      const start = await call('/api/partner/auth/google/start');
      assert.equal(start.status, 302);
      const authUrl = new URL(start.headers.get('location'));
      sentChallenge = authUrl.searchParams.get('code_challenge');
      const state = authUrl.searchParams.get('state');
      const callback = '/api/partner/auth/google/callback?state=' + state + '&code=' + account;
      const bad = await call(callback);
      assert.match(bad.headers.get('location'), /^\/partner\?auth_error=/);
      const cookie = cookieOf(start, 'moveon_partner_state');
      const valid = await call(callback, { cookie });
      if (expected) assert.equal(valid.headers.get('location'), '/partner');
      else assert.match(valid.headers.get('location'), /^\/partner\?auth_error=/);
      assert.match((await call(callback, { cookie })).headers.get('location'), /^\/partner\?auth_error=/);
      return cookieOf(valid, 'moveon_partner');
    }

    assert.equal((await call('/api/partner/dashboard')).status, 401);
    assert.equal(await oauth('unverified', false), undefined);
    const publishedCookie = await oauth('publishedonly');
    const publishedDashboard = await call('/api/partner/dashboard', { cookie: publishedCookie }).then((r) => r.json());
    assert.deepEqual(publishedDashboard.vehicles.map(({ id }) => id), [publishedOnly.listing.id]);
    const pendingCookie = await oauth('pending');
    const pendingDashboard = () => call('/api/partner/dashboard', { cookie: pendingCookie }).then((r) => r.json());
    const beforeReview = await pendingDashboard();
    assert.equal(beforeReview.applications.length, 2);
    assert.ok(beforeReview.applications.every(({ status }) => status === 'submitted'));
    assert.deepEqual(beforeReview.vehicles, []);
    assert.deepEqual(beforeReview.payments, []);
    const listingPath = '/api/partner/listings/' + pending.listing.id;
    assert.equal((await call(listingPath)).status, 401);
    const pendingDetails = await call(listingPath, { cookie: pendingCookie }).then((response) => response.json());
    assert.equal(pendingDetails.status, 'submitted');
    assert.equal(pendingDetails.contact.email, 'pending@gmail.com');
    assert.equal(pendingDetails.length, '12');
    assert.ok(pendingDetails.equipment.includes('sink'));
    assert.deepEqual(pendingDetails.rates, [{ period: 'daily', amount_paise: 100000 }]);
    assert.doesNotMatch(JSON.stringify(pendingDetails), /admin_id|private_key|customer_paise|commission_value|idempotency_key/);
    assert.deepEqual(pendingDetails.files.map(({ id }) => id), [documentFile.id, photoFile.id]);
    const documentPath = listingPath + '/attachments/' + documentFile.id;
    assert.equal((await call(documentPath)).status, 401);
    const openedDocument = await call(documentPath, { cookie: pendingCookie });
    assert.equal(openedDocument.status, 200);
    assert.equal(openedDocument.headers.get('content-type'), 'application/pdf');
    assert.match(openedDocument.headers.get('content-disposition'), /^inline;.*Permit%20report\.pdf$/);
    assert.equal(openedDocument.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await openedDocument.arrayBuffer()), evidence);
    const openedPhoto = await call(listingPath + '/attachments/' + photoFile.id, { cookie: pendingCookie });
    assert.equal(openedPhoto.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(Buffer.from(await openedPhoto.arrayBuffer()), image);
    const cookie = await oauth('first');
    const otherCookie = await oauth('second');
    assert.equal((await call(listingPath, { cookie: otherCookie })).status, 404);
    assert.equal((await call(documentPath, { cookie: otherCookie })).status, 404);
    assert.equal((await call('/api/partner/listings/' + first.listing.id + '/attachments/' + documentFile.id, { cookie })).status, 404);
    const publishedDetails = await call('/api/partner/listings/' + published.listing.id, { cookie });
    assert.equal(publishedDetails.status, 200);
    assert.equal((await publishedDetails.json()).status, 'published');
    const dashboard = await (await call('/api/partner/dashboard', { cookie })).json();
    assert.equal(dashboard.owner.email, 'first@gmail.com');
    assert.deepEqual(dashboard.vehicles.map(({ title }) => title), ['First truck', 'Published application truck']);
    assert.equal(dashboard.bookings.find(({ id }) => id === booking.id).remaining, 75000);
    assert.equal(dashboard.bookings.find(({ id }) => id === booking.id).payout_status, 'pending_payout');
    const unpaid = dashboard.bookings.find(({ id }) => id === unpaidOnPublished.id);
    assert.equal(unpaid.remaining, 100000);
    assert.equal(unpaid.payout_status, 'awaiting_customer_payment');
    assert.deepEqual(dashboard.payments.map(({ amount }) => amount), [25000]);
    assert.doesNotMatch(JSON.stringify(dashboard), /Private Customer|private transfer|Other truck|second@gmail/);
    assert.equal((await call('/api/admin/me', { cookie })).status, 401);
    const calendar = (id, month) => call('/api/partner/calendar?vehicle=' + id + '&month=' + month, { cookie });
    assert.equal((await calendar(second.listing.id, today().slice(0, 7))).status, 404);
    const dates = [add(today(), 1), add(today(), 4), add(today(), 7)];
    const week = await call('/api/partner/calendar?' + new URLSearchParams({
      vehicle: published.listing.id, from: today(), to: add(today(), 7),
    }), { cookie });
    assert.equal(week.status, 200);
    for (const [index, day] of dates.entries()) {
      const response = await calendar(first.listing.id, day.slice(0, 7));
      assert.equal(response.status, 200, await response.clone().text());
      assert.equal((await response.json()).days.find((item) => item.day === day).status,
        ['pickup_buffer', 'confirmed', 'dropoff_buffer'][index]);
    }

    const document = await PDFDocument.create();
    document.addPage();
    const bytes = Buffer.from(await document.save());
    const invoice = { booking: booking.id, date: today(), number: 'INV-001', amount: '1000.00', pdf: bytes.toString('base64') };
    const postInvoice = (body) => call('/api/partner/invoices', { cookie, body });
    assert.equal((await postInvoice({ ...invoice, booking: foreign.id })).status, 404);
    assert.equal((await postInvoice({ ...invoice, booking: reserved.id })).status, 409);
    assert.equal((await postInvoice({ ...invoice, pdf: 'YmFk' })).status, 422);
    const concurrent = await Promise.all([postInvoice(invoice), postInvoice(invoice)]);
    assert.deepEqual(concurrent.map(({ status }) => status).sort(), [200, 409], await concurrent[0].clone().text());
    const { id } = await concurrent.find((response) => response.ok).json();
    const filePath = '/api/partner/invoices/' + id + '/file';
    assert.equal((await call(filePath, { cookie: otherCookie })).status, 404);
    const file = await call(filePath, { cookie });
    assert.equal(file.headers.get('content-type'), 'application/pdf');
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes);

    const login = await call('/api/local-login', { body: { name: 'review', password: staff.code } });
    const adminCookie = cookieOf(login, 'moveon_local_admin');
    // Owner changes need explicit admin approval; other owners cannot change rates.
    const pricePath = '/api/partner/listings/' + first.listing.id;
    assert.equal((await call(pricePath, { cookie: otherCookie, body: { period: 'daily', amount: '1200' } })).status, 404);
    assert.equal((await call(pricePath, { cookie, body: { period: 'daily', amount: '-1' } })).status, 422);
    assert.equal((await call(pricePath, { cookie, body: { period: 'daily', amount: '1200' } })).status, 200);
    assert.equal(Number((await q('SELECT owner_paise FROM moveon.rates WHERE listing_id=$1', first.listing.id))[0].owner_paise), 100000);
    assert.equal((await call(pricePath, { cookie, body: { period: 'daily', amount: '1300' } })).status, 409);
    const priceReview = '/api/admin/price-requests/' + first.listing.id;
    const proposed = await call(priceReview, { cookie: adminCookie }).then((r) => r.json());
    assert.equal((await call(priceReview, { cookie: adminCookie, body: { id: proposed[0].id, status: 'approved', type: 'percent', commission: '10' } })).status, 200);
    const updatedRate = (await q('SELECT owner_paise,customer_paise FROM moveon.rates WHERE listing_id=$1', first.listing.id))[0];
    assert.equal(Number(updatedRate.owner_paise), 120000);
    assert.equal(Number(updatedRate.customer_paise), 132000);
    assert.equal((await call(priceReview, { cookie: adminCookie, body: { id: proposed[0].id, status: 'approved', type: 'percent', commission: '10' } })).status, 409);
    assert.equal((await call(pricePath, { cookie, body: { period: 'daily', amount: '1400' } })).status, 200);
    const next = await call(priceReview, { cookie: adminCookie }).then((r) => r.json());
    assert.equal((await call(priceReview, { cookie: adminCookie, body: { id: next[0].id, status: 'rejected', reason: 'Rate needs discussion.' } })).status, 200);
    assert.equal(Number((await q('SELECT owner_paise FROM moveon.rates WHERE listing_id=$1', first.listing.id))[0].owner_paise), 120000);
    const visitPath = '/api/vehicles/' + first.listing.id + '/visit';
    const visitor = randomUUID();
    assert.equal((await call(visitPath, { body: { visitor } })).status, 200);
    assert.equal((await call(visitPath, { body: { visitor } })).status, 200);
    const withVisits = await call('/api/partner/dashboard', { cookie }).then((r) => r.json());
    assert.equal(withVisits.vehicles.find((v) => v.id === first.listing.id).visits, 1);
    const requestPath = '/api/admin/requests/' + pending.listing.id;
    const adminView = await call(requestPath, { cookie: adminCookie }).then((r) => r.json());
    assert.equal((await call(requestPath, { cookie: pendingCookie, body: { action: 'deleted', revision: adminView.listing.revision } })).status, 401);
    await q("INSERT INTO moveon.staff(id,permissions) VALUES('local:junior',ARRAY['vehicles','owners'])");
    const junior = await call('/api/local-login', { body: { name: 'junior', password: staff.code } });
    const juniorCookie = cookieOf(junior, 'moveon_local_admin');
    assert.equal((await call(requestPath, { cookie: juniorCookie, body: { action: 'deleted', revision: adminView.listing.revision } })).status, 403);
    const openListing = '/api/admin/requests/' + first.listing.id;
    const openDetail = await call(openListing, { cookie: adminCookie }).then((r) => r.json());
    assert.equal((await call(openListing, {
      cookie: adminCookie, body: { action: 'deleted', revision: openDetail.listing.revision },
    })).status, 409);
    let revision = adminView.listing.revision;
    const update = async (action, reason, expected = 200) => {
      const response = await call(requestPath, { cookie: adminCookie, body: { action, reason, revision } });
      assert.equal(response.status, expected, await response.clone().text());
      if (response.ok) revision = (await response.json()).listing.revision;
    };
    await update('under_review');
    await update('approved');
    assert.equal((await pendingDashboard()).applications.find(({ id }) => id === pending.listing.id).status, 'approved');
    await update('rejected', undefined, 422);
    await update('rejected', 'Please submit current ownership evidence.');
    const rejected = (await pendingDashboard()).applications.find(({ id }) => id === pending.listing.id);
    assert.deepEqual(rejected.history.map(({ status }) => status), ['rejected', 'approved', 'under_review', 'submitted']);
    assert.equal(rejected.history[0].reason, 'Please submit current ownership evidence.');
    assert.ok(!Object.hasOwn(rejected.history[0], 'admin_id'));
    assert.ok(!dashboard.applications.some(({ id }) => id === pending.listing.id));
    await update('deleted');
    assert.ok(!(await pendingDashboard()).applications.some(({ id }) => id === pending.listing.id));
    assert.equal((await call(listingPath, { cookie: pendingCookie })).status, 404);
    assert.equal((await call(documentPath, { cookie: pendingCookie })).status, 404);
    const deleted = await call('/api/admin/ops/fleet?status=deleted', { cookie: adminCookie }).then((r) => r.json());
    assert.ok(deleted.rows.some(({ id, status }) => id === pending.listing.id && status === 'deleted'));
    assert.equal((await call(requestPath, { cookie: juniorCookie })).status, 404);
    const juniorFleet = await call('/api/admin/ops/fleet?status=deleted', { cookie: juniorCookie }).then((r) => r.json());
    assert.equal(juniorFleet.rows.length, 0);
    const reviewPath = '/api/admin/partner-invoices/review/';
    assert.equal((await call(reviewPath + id, { cookie, body: { status: 'approved' } })).status, 401);
    assert.equal((await call(reviewPath + id, { cookie: adminCookie, body: { status: 'rejected' } })).status, 422);
    assert.equal((await call(reviewPath + id, { cookie: adminCookie, body: { status: 'rejected', note: 'Correct the invoice number.' } })).status, 200);
    const resubmission = await postInvoice({ ...invoice, number: 'INV-002' });
    assert.equal(resubmission.status, 200, await resubmission.clone().text());
    const retry = await resubmission.json();
    assert.equal((await call(reviewPath + retry.id, { cookie: adminCookie, body: { status: 'approved' } })).status, 200);
    const after = await (await call('/api/partner/dashboard', { cookie })).json();
    assert.deepEqual(after.invoices.map((row) => row.status), ['approved', 'rejected']);

    const cancelled = await call('/api/admin/ops/bookings', { cookie: adminCookie, body: {
      action: 'cancel', key: randomUUID(), id: reserved.id, revision: reserved.revision,
      reason: 'Internal reason', cancellation: 'Vehicle maintenance', fee: 0, ownerFee: 0,
    } });
    assert.equal(cancelled.status, 200, await cancelled.clone().text());
    const closed = await (await call('/api/partner/dashboard', { cookie })).json();
    const cancelledBooking = closed.bookings.find(({ id }) => id === reserved.id);
    assert.equal(cancelledBooking.status, 'cancelled');
    assert.equal(cancelledBooking.cancellation.by, 'moveon');
    assert.equal(cancelledBooking.cancellation.note, 'Vehicle maintenance');
    assert.ok(!JSON.stringify(cancelledBooking).includes('Internal reason'));
    const changedCalendar = await call('/api/partner/calendar?' + new URLSearchParams({
      vehicle: first.listing.id, from: today(), to: add(today(), 9),
    }), { cookie });
    assert.equal(changedCalendar.status, 200, await changedCalendar.clone().text());
    const availability = await changedCalendar.json();
    assert.ok(availability.cancellations.some(({ reference, by }) => reference === reserved.reference && by === 'moveon'));
    assert.ok(!availability.days.some(({ reference }) => reference === reserved.reference));

    const pendingPath = '/api/admin/ops/finance?financeView=owner-pending&city=Chennai';
    const pendingPayouts = await call(pendingPath, { cookie: adminCookie });
    assert.equal(pendingPayouts.status, 200, await pendingPayouts.clone().text());
    const payoutRow = (await pendingPayouts.json()).rows.find(({ id }) => id === booking.id);
    assert.equal(payoutRow.payable_now, 75000);
    assert.equal(payoutRow.ready, true);
    const payload = {
      key: randomUUID(), action: 'finance', kind: 'payout', status: 'paid', id: payoutRow.id, revision: payoutRow.revision,
      amount: '750.00', method: 'Bank transfer', transaction: 'PAYOUT-QA-001',
      date: today(), payer: 'Moveon', recipient: 'First Owner', reason: 'Verified transfer',
    };
    const payout = await call('/api/admin/ops/finance', { cookie: adminCookie, body: payload });
    assert.equal(payout.status, 200, await payout.clone().text());
    const { reference } = await payout.json();
    assert.equal((await call('/api/admin/ops/finance', { cookie: adminCookie, body: payload }).then((r) => r.json())).reference, reference);
    assert.ok(!(await call(pendingPath, { cookie: adminCookie }).then((r) => r.json())).rows.some(({ id }) => id === booking.id));
    const paid = await call('/api/admin/ops/finance?financeView=owner-paid&city=Chennai&export=xlsx', { cookie: adminCookie });
    assert.equal(paid.status, 200, await paid.clone().text());
    assert.equal((await paid.json()).rows.find((entry) => entry.reference === reference).amount, 75000);
    const settled = await call('/api/partner/dashboard', { cookie }).then((r) => r.json());
    assert.equal(settled.bookings.find(({ id }) => id === booking.id).payout_status, 'settled');
    assert.ok(settled.payments.some((entry) => entry.reference === reference && entry.status === 'paid' && entry.amount === 75000));

    await q("UPDATE moveon.owners SET account='inactive' WHERE id=$1", first.owner.id);
    assert.equal((await call('/api/partner/dashboard', { cookie })).status, 403);
    assert.equal((await call('/api/partner/logout', { cookie: otherCookie, method: 'POST' })).status, 200);
    assert.equal((await call('/api/partner/dashboard', { cookie: otherCookie })).status, 401);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
