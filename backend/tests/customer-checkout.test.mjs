import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { today } from '../../shared/enquiries.ts';
import { localAdminAuth } from '../admin-auth.mjs';
import { startLocal } from '../local.mjs';
import { add } from '../rentals.mjs';
import { insert, ownerColumns, vehicleColumns } from '../submissions.mjs';
import { submission } from './fixture.mjs';

test('customer checkout confirms once, records test payments and blocks overlapping dates', async () => {
  const root = await mkdtemp(join(tmpdir(), 'moveon-checkout-'));
  const auth = localAdminAuth();
  const app = await startLocal(root, async () => {}, auth);
  try {
    const fixture = submission();
    const vehicle = await app.db.transaction(async (tx) => {
      const owner = await insert(tx, 'owners', ownerColumns, fixture.owner);
      const row = await insert(tx, 'listings', ['owner_id', 'idempotency_key', ...vehicleColumns], {
        ...fixture.vehicle, owner_id: owner.id, idempotency_key: randomUUID(),
      });
      await tx.query(`INSERT INTO moveon.rates(listing_id,period,owner_paise,customer_paise,commission_type,commission_value,needs_recheck)
        VALUES($1,'daily',100000,110000,'percent',10,false)`, [row.id]);
      for (const kind of Object.keys(fixture.consents)) {
        await tx.query("INSERT INTO moveon.consents(listing_id,kind,policy_version) VALUES($1,$2,'test-v1')", [row.id, kind]);
      }
      for (const status of ['under_review', 'approved', 'published']) {
        await tx.query('SELECT moveon.transition($1,$2,$3)', [row.id, status, 'local:review']);
      }
      return row;
    });
    const token = randomBytes(32).toString('hex');
    const dates = { vehicleId: vehicle.id, period: 'daily', start: add(today(), 10), end: add(today(), 12) };
    const body = { dates, key: randomUUID(), total: 330000,
      contact: { name: 'Checkout customer', email: 'checkout@example.test', phone: '+919000000005' } };
    const call = (path, data, bearer = token) => fetch(app.origin + '/api/checkout/' + path, {
      method: data ? 'POST' : 'GET', body: data ? JSON.stringify(data) : undefined,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + bearer },
    });
    const quote = await call('availability', dates);
    assert.equal(quote.status, 200, await quote.clone().text());
    assert.equal((await quote.json()).total, body.total);
    assert.equal((await call('test-payment', { ...body, total: 1 })).status, 409);
    const completed = await call('test-payment', body);
    assert.equal(completed.status, 200, await completed.clone().text());
    const receipt = await completed.json();
    assert.equal(receipt.status, 'confirmed');
    assert.equal((await (await call('test-payment', body)).json()).reference, receipt.reference);
    const other = randomBytes(32).toString('hex');
    const buffer = { ...dates, start: add(dates.end, 3), end: add(dates.end, 3) };
    assert.equal((await call('availability', buffer, other)).status, 409);
    assert.equal((await call('test-payment', { ...body, key: randomUUID() }, other)).status, 409);
    assert.equal((await (await call('rentals')).json()).length, 1);
    assert.deepEqual(await (await call('rentals', undefined, other)).json(), []);
    const days = await app.db.query("SELECT day::text AS day FROM moveon.reserved_days WHERE listing_id=$1 ORDER BY day", [vehicle.id]);
    assert.equal(days.rows.length, 9);
    assert.equal(days.rows[0].day, add(dates.start, -3));
    assert.equal(days.rows.at(-1).day, add(dates.end, 3));
    const blocked = await (await call('blocked/' + vehicle.id)).json();
    assert.deepEqual(blocked.days, days.rows.map(({ day }) => day));
    assert.equal(blocked.bufferDays, 3);
    const login = await fetch(app.origin + '/api/local-login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'review', password: auth.code }) });
    const cookie = login.headers.get('set-cookie')?.split(';')[0];
    const list = await fetch(app.origin + '/api/admin/ops/bookings', { headers: { Cookie: cookie } });
    assert.equal(list.status, 200, await list.clone().text());
    const booking = (await list.json()).rows.find(({ reference }) => reference === receipt.reference);
    assert.equal(booking?.status, 'confirmed');
    const finance = await app.db.query("SELECT count(*)::int AS count FROM moveon.operations WHERE section='finance' AND booking_id=$1 AND status='received'", [booking.id]);
    assert.equal(finance.rows[0].count, 1);
    const update = (section, payload) => fetch(app.origin + '/api/admin/ops/' + section, {
      method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: randomUUID(), id: booking.id, ...payload }),
    });
    const readReceipt = async () => (await (await call('rentals')).json())[0];
    const extensionPath = 'rentals/' + receipt.reference + '/extension/';
    const newEnd = add(dates.end, 2);
    assert.equal((await call(extensionPath + 'quote', { end: newEnd }, other)).status, 404);
    assert.equal((await call(extensionPath + 'quote', { end: dates.end })).status, 422);
    const estimate = await call(extensionPath + 'quote', { end: newEnd });
    assert.equal(estimate.status, 200, await estimate.clone().text());
    const price = await estimate.json();
    assert.deepEqual(price, { revision: booking.revision, end: newEnd, currentRent: 330000, newRent: 550000, amount: 220000 });
    assert.equal((await call(extensionPath + 'pay', { ...price, amount: 1 })).status, 409);
    assert.equal((await call(extensionPath + 'pay', { revision: price.revision, amount: price.amount })).status, 422);
    assert.equal((await call(extensionPath + 'pay', price, other)).status, 404);
    assert.equal((await readReceipt()).summary.dates.end, dates.end);
    const agreementPath = 'rentals/' + receipt.reference + '/agreement';
    assert.equal((await readReceipt()).agreement, null);
    assert.equal((await call(agreementPath)).status, 404);
    const agreement = await PDFDocument.create();
    agreement.addPage().drawText('Rental agreement');
    const pdf = Buffer.from(await agreement.save());
    const uploaded = await update('bookings', { action: 'agreement', revision: booking.revision, mime: 'application/pdf',
      file: pdf.toString('base64') });
    assert.equal(uploaded.status, 200, await uploaded.clone().text());
    assert.ok((await readReceipt()).agreement.uploadedAt);
    assert.equal((await call(agreementPath, undefined, other)).status, 404);
    const anonymous = await fetch(app.origin + '/api/checkout/' + agreementPath);
    assert.equal(anonymous.status, 401);
    const download = await call(agreementPath);
    assert.equal(download.status, 200, await download.clone().text());
    assert.equal(download.headers.get('content-type'), 'application/pdf');
    assert.equal(download.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf);
    const detailsPath = app.origin + '/api/admin/ops/bookings?id=' + booking.id;
    const [signed] = (await (await fetch(detailsPath, { headers: { Cookie: cookie } })).json()).rows;
    assert.equal(signed.agreement, 'signed');
    const evidence = signed.files.find((file) => file.purpose === 'agreement');
    const proof = await update('proof', { id: evidence.id });
    assert.equal(proof.status, 200, await proof.clone().text());
    const preview = await fetch(app.origin + (await proof.json()).url, { headers: { Cookie: cookie } });
    assert.equal(preview.status, 200, await preview.clone().text());
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), pdf);
    const replacement = await PDFDocument.create();
    replacement.addPage().drawText('Updated rental agreement');
    const updatedPdf = Buffer.from(await replacement.save());
    assert.equal((await update('bookings', { action: 'agreement', revision: signed.revision,
      mime: 'application/pdf', file: updatedPdf.toString('base64') })).status, 200);
    assert.deepEqual(Buffer.from(await (await call(agreementPath)).arrayBuffer()), updatedPdf);
    const [updatedBooking] = (await (await fetch(detailsPath, { headers: { Cookie: cookie } })).json()).rows;

    const cancelled = await update('bookings', { action: 'cancel', revision: updatedBooking.revision,
      reason: 'Internal cancellation note', cancellation: 'Vehicle unavailable', fee: 0, ownerFee: 0 });
    assert.equal(cancelled.status, 200, await cancelled.clone().text());
    let updated = await readReceipt();
    assert.equal(updated.status, 'cancelled');
    assert.equal(updated.cancellation.by, 'moveon');
    assert.equal(updated.cancellation.note, 'Vehicle unavailable');
    assert.ok(updated.agreement.uploadedAt);
    assert.equal(updated.cancellation.refundPending, body.total);
    assert.ok(!JSON.stringify(updated).includes('Internal cancellation note'));
    assert.equal((await (await call('test-payment', body)).json()).status, 'cancelled');
    assert.deepEqual(await (await call('rentals', undefined, other)).json(), []);
    assert.deepEqual((await (await call('blocked/' + vehicle.id)).json()).days, []);
    assert.equal((await call('availability', dates, other)).status, 200);

    const detail = await fetch(app.origin + '/api/admin/ops/bookings?id=' + booking.id, { headers: { Cookie: cookie } });
    const [closed] = (await detail.json()).rows;
    for (const [index, entry] of closed.entries.entries()) {
      const refund = await update('finance', { revision: closed.revision + index,
        kind: entry.kind === 'deposit' ? 'deposit_refund' : 'refund', original: entry.id,
        amount: entry.amount / 100, date: today(), method: 'UPI', transaction: 'refund-' + entry.kind,
        payer: 'Moveon', recipient: 'Customer', reason: 'Cancellation refund' });
      assert.equal(refund.status, 200, await refund.clone().text());
    }
    updated = await readReceipt();
    assert.equal(updated.cancellation.refunded, body.total);
    assert.equal(updated.cancellation.refundPending, 0);
    const fresh = await call('test-payment', { ...body, dates: { ...dates, start: today(), end: add(today(), 2) }, key: randomUUID() });
    assert.equal(fresh.status, 200, await fresh.clone().text());
    const rental = await fresh.json();
    const getLifecycle = async () => (await (await call('rentals')).json()).find((row) => row.reference === rental.reference);
    const [freshBooking] = (await (await fetch(app.origin + '/api/admin/ops/bookings?search=' + rental.reference,
      { headers: { Cookie: cookie } })).json()).rows;
    const handover = await update('bookings', { id: freshBooking.id, revision: freshBooking.revision,
      action: 'handover', notes: 'Truck handed over.', confirm: true });
    assert.equal(handover.status, 200, await handover.clone().text());
    assert.equal((await getLifecycle()).status, 'active');
    assert.ok((await getLifecycle()).handedOverAt);
    const returned = await update('bookings', { id: freshBooking.id, revision: freshBooking.revision + 1,
      action: 'return', notes: 'Truck returned.' });
    assert.equal(returned.status, 200, await returned.clone().text());
    assert.equal((await getLifecycle()).status, 'completed');
    assert.ok((await getLifecycle()).returnedAt);
    const [lastDay] = (await app.db.query('SELECT max(day)::text AS day FROM moveon.reserved_days WHERE operation=$1',
      [freshBooking.id])).rows;
    assert.equal(lastDay.day, add(today(), 3));
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
