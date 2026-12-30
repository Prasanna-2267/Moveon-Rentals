import { exercise } from './rentals.mjs';
import { createHmac } from 'node:crypto';
import { cancelBooking, createCheckout, createExtension, receiveRazorpay } from '../razorpay.mjs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { submission } from './fixture.mjs';
import { startLocal } from '../local.mjs';
import { localAdminAuth } from '../admin-auth.mjs';
import { localStorageAdapter } from '../storage.mjs';
import { cleanupAbandoned } from '../retention.mjs';
import { receive } from '../enquiries.mjs';
import { registrationVehicleFields } from '../../shared/listingValidation.ts';

test('Private corrections and retention', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'moveon-corrections-'));
  const auth = localAdminAuth();
  const app = await startLocal(root, async (token) => assert.ok(token), auth, {
    lookup: async () => ({ state: 'Tamil Nadu' }),
  });
  t.after(() => app.close());
  const { db } = app;
  const storage = await localStorageAdapter(join(root, '.storage'));
  const filePath = (id) => join(root, '.storage', 'private', id);
  const login = await fetch(app.origin + '/api/local-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'review', password: auth.code }),
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  let session = '';
  async function api(path, body, status = 200, key = crypto.randomUUID()) {
    const r = await fetch(app.origin + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        authorization: 'Bearer ' + session,
        cookie: path.startsWith('admin/') ? cookie : '',
      },
      body: JSON.stringify(body),
    });
    const json = r.headers.get('content-type').includes('json') ? await r.json() : await r.arrayBuffer();
    assert.equal(r.status, status, path.split('/')[0] + ' ' + json.message);
    return json;
  }
  async function begin() {
    session = (await api('upload-sessions', { turnstile: 'test' })).session;
  }
  const bytes = await sharp({ create: { width: 100, height: 60, channels: 3, background: '#174c3c' } })
    .jpeg()
    .toBuffer();
  async function upload(kind, verify = true) {
    const meta = { kind, name: 'sample.jpg', size: bytes.length, type: 'image/jpeg' };
    const slot = await api('uploads/presign', meta);
    assert.ok(
      (
        await fetch(app.origin + slot.url, {
          method: 'PUT',
          headers: { 'Content-Type': meta.type },
          body: bytes,
        })
      ).ok,
    );
    if (verify) await api('uploads/verify', { id: slot.id });
    return { ...meta, uploadId: slot.id };
  }
  async function submit() {
    await begin();
    const data = submission();
    for (let i = 0; i < 3; i++) data.photos[i] = { ...(await upload('photos')), cover: i === 0 };
    data.documents = [{ ...(await upload('documents')), document_type: 'ownership' }];
    await api('listings', { data, turnstile: 'test' });
    return (await api('admin/requests'))[0].id;
  }
  const other = await submit(),
    id = await submit();
  const path = 'admin/requests/' + id;
  let d = await api(path);
  const action = async (action, extra = {}, status = 200) => {
    const result = await api(path, { revision: d.listing.revision, action, ...extra }, status);
    if (status === 200) d = result;
  };
  const blocked = () => action('delete_documents', { confirmed: true }, 422);
  const correction = (token, route = 'open', extra = {}, status = 200, target = id) =>
    api('corrections/' + target + '/' + route, { token, ...extra }, status);
  const request = () => action('more_info_required', { reason: 'Please correct the kitchen description.' });
  await blocked();
  await action('under_review');
  await blocked();
  await action('link', { owner: d.matches[0].id });
  await request();
  await blocked();
  await t.test('Expired, replaced and wrong-listing tokens fail with a clear message', async () => {
    const first = d.editToken;
    assert.match(first, /^[a-f0-9]{64}$/);
    const {
      rows: [stamp],
    } = await db.query(
      "SELECT token_hash,expires_at-created_at=interval '168 hours' AS correct FROM moveon.edit_tokens WHERE listing_id=$1",
      [id],
    );
    assert.ok(stamp.correct);
    assert.equal(
      Buffer.from(stamp.token_hash).toString('hex'),
      createHash('sha256').update(first).digest('hex'),
    );
    assert.ok(!JSON.stringify(await api(path)).includes(first));
    await db.query(
      "UPDATE moveon.edit_tokens SET created_at=now()-interval '8 days',expires_at=now()-interval '1 day'",
    );
    assert.match((await correction(first, 'open', {}, 410)).message, /expired/);
    await action('renew_link');
    const second = d.editToken;
    await action('renew_link');
    assert.match((await correction(second, 'open', {}, 410)).message, /replaced/);
    const otherPath = 'admin/requests/' + other;
    const started = await api(otherPath, { action: 'under_review', revision: 1 });
    await api(otherPath, {
      action: 'more_info_required',
      revision: started.listing.revision,
      reason: 'Check dimensions',
    });
    assert.match((await correction(d.editToken, 'open', {}, 410, other)).message, /another request/);
  });
  const token = d.editToken;
  const { owner, vehicle, rates, revision, photos, documents, reason } = await correction(token);
  const data = { owner, vehicle, rates, photos, documents, consents: submission().consents };
  const save = (value, status = 200) =>
    correction(token, 'submit', { revision, data: value, turnstile: 'test' }, status);
  await begin();
  await t.test('Existing answers, private photo previews and document names only', async () => {
    assert.match(reason, /kitchen/);
    assert.deepEqual(owner, submission().owner);
    assert.equal(photos.length, 3);
    assert.equal(documents[0].name, 'sample.jpg');
    assert.doesNotMatch(JSON.stringify(documents), /private_key|url|base64/i);
    await correction(token, 'photo', { photo: photos[0].uploadId });
    await correction(token, 'photo', { photo: documents[0].uploadId }, 404);
  });
  await t.test(
    'Owner cannot change workflow, customer prices, unrelated files or another owner profile',
    async () => {
      const otherDetail = await api('admin/requests/' + other);
      for (const change of [
        (x) => (x.vehicle.status = 'published'),
        (x) => (x.rates.commission = 20),
        (x) => x.vehicle.deposit_paise++,
        (x) => (x.vehicle.owner_id = otherDetail.owner.id),
        (x) => (x.vehicle.customer_paise = 1),
        (x) => (x.photos[0].uploadId = otherDetail.files.find((f) => f.kind === 'photo').id),
        (x) => (x.documents[0].uploadId = otherDetail.files.find((f) => f.kind === 'document').id),
      ]) {
        const altered = structuredClone(data);
        change(altered);
        await save(altered, 422);
      }
      assert.equal((await api(path)).listing.status, 'more_info_required');
    },
  );
  await t.test(
    'Replacement, change history, notification, used link and shared owner isolation',
    async () => {
      data.rates.daily = 150000;
      data.vehicle.description = 'Corrected kitchen description';
      data.owner.full_name = 'Corrected Owner';
      data.documents = [{ ...(await upload('documents')), document_type: 'insurance' }];
      await save(data);
      assert.match((await correction(token, 'open', {}, 410)).message, /used/);
      await save(data, 410);
      d = await api(path);
      assert.equal(d.listing.status, 'submitted');
      assert.equal(d.owner.full_name, data.owner.full_name);
      assert.equal((await api('admin/requests/' + other)).owner.full_name, 'Test Owner');
      assert.ok(d.history.some((h) => /vehicle.description.*documents/.test(h.note)));
      assert.equal(Number(d.rates.find((r) => r.period === 'daily').owner_paise), 150000);
      assert.equal((await api('admin/notifications')).filter((n) => n.listing_id === id).length, 2);
    },
  );
  await t.test(
    'Deletion requires rejection or archival and explicit confirmation, removes old versions and invalidates links',
    async () => {
      const proof = data.documents[0].uploadId;
      const link = (await api('admin/links/' + proof, {})).url.slice(5);
      await api(link);
      await action('under_review');
      await action('rejected', { reason: 'Test rejection' });
      await action('delete_documents', {}, 422);
      await action('delete_documents', { confirmed: true });
      for (const key of [proof, documents[0].uploadId])
        await assert.rejects(access(filePath(key + '.raw')), { code: 'ENOENT' });
      await api(link, undefined, 404);
      const audit = (await db.query("SELECT * FROM moveon.admin_audit WHERE action='delete_documents'")).rows;
      assert.equal(audit.length, 2);
      assert.ok(
        audit.every((r) => r.no_open_deal_confirmed && r.admin_id === 'local:review' && r.created_at),
      );
    },
  );
  await t.test('Deletion blocked in approved and published', async () => {
    await action('under_review');
    await action('approved');
    await blocked();
    await action('price', {
      reason: 'Initial check or revised rate',
      rates: [
        { period: 'daily', type: 'percent', commission: '10', override: '', quote: false },
        { period: 'event', quote: true },
      ],
    });
    await action('published', { photos: photos.map((f) => f.uploadId) });
    await blocked();
  });
  await t.test('Adding a photo to a published listing keeps the new file private', async () => {
    const publicPhotos = async () => (await api('vehicles')).find((vehicle) => vehicle.id === id).photos;
    const before = await publicPhotos();
    const specs = await api('admin/specifications/' + id);
    await begin();
    const added = { ...(await upload('photos')), cover: false };
    await action('specifications', { reason: 'Added a photo for review', session,
      data: { photos: [...specs.photos, added] } });
    assert.equal(d.listing.status, 'published');
    assert.ok(d.files.some((file) => file.id === added.uploadId && !file.approved_by));
    assert.deepEqual(await publicPhotos(), before);
  });
  await t.test('Private owner rate changes preserve published prices and block reuse', async () => {
    await action('rate_link');
    const code = d.editToken;
    const view = await correction(code);
    assert.deepEqual(Object.keys(view).sort(), ['rates', 'ratesOnly', 'reference', 'revision']);
    const update = {
      revision: view.revision,
      turnstile: 'test',
      data: { rates: { ...view.rates, daily: 190000 } },
    };
    await correction(code, 'submit', { ...update, data: { ...update.data, commission: 10 } }, 422);
    await correction(code, 'submit', update);
    await correction(code, 'open', {}, 410);
    d = await api(path);
    const daily = d.rates.find((r) => r.period === 'daily');
    assert.equal(Number(daily.customer_paise), 165000);
    assert.equal(Number(daily.owner_paise), 190000);
    assert.equal(daily.needs_recheck, true);
    assert.equal(d.listing.status, 'published');
    const price = async () =>
      Number(
        (await api('vehicles')).find((v) => v.id === id).prices.find((p) => p.period === 'daily')
          .customerPaise,
      );
    assert.equal(await price(), 165000);
    assert.ok(d.history.some((h) => h.action === 'Updated daily owner rate' && h.note.includes('1900.00')));
    await action('price', {
      reason: 'Initial check or revised rate',
      rates: [
        { period: 'daily', type: 'percent', commission: '10', override: '', quote: false },
        { period: 'event', quote: true },
      ],
    });
    assert.equal(await price(), 209000);
  });
  await t.test(
    'All enquiry sources, duplicate prevention, inbox authorization and concurrency',
    async (t) => {
      const base = {
        consent: 'yes',
        name: 'Demo Customer',
        phone: '9000000000',
        message: 'Test',
        start: '2099-12-11',
      };
      const vehicleQuery = {
        data: { ...base, source: 'vehicle', period: 'daily', listing: id, end: '2099-12-14' },
        turnstile: 'test',
      };
      const key = crypto.randomUUID();
      const receipt = await api('enquiries', vehicleQuery, 200, key);
      assert.match(receipt.reference, /^MOV-ENQ-\d{6,}$/);
      assert.deepEqual(await api('enquiries', vehicleQuery, 200, key), receipt);
      assert.deepEqual(await api('enquiries', vehicleQuery), receipt);
      await api('enquiries', {
        turnstile: 'test',
        data: {
          ...base,
          source: 'event',
          end: '2099-12-11',
          city: 'Chennai',
          eventType: 'Wedding',
          guests: 'Under 200 guests',
          fleet: '1 Food Truck',
        },
      });
      await api('enquiries', {
        turnstile: 'test',
        data: {
          name: 'Demo',
          phone: base.phone,
          consent: 'yes',
          source: 'contact',
          topic: 'Vehicle Rental Enquiry',
          city: 'Chennai',
          message: 'Need a vehicle',
        },
      });
      await api('enquiries', { ...vehicleQuery, data: { ...vehicleQuery.data, status: 'closed' } }, 422);
      await api('enquiries', { ...vehicleQuery, data: { ...vehicleQuery.data, end: '2099-12-10' } }, 422);
      await api(
        'enquiries',
        { ...vehicleQuery, data: { ...vehicleQuery.data, message: 'Different' } },
        409,
        key,
      );
      const items = await api('admin/enquiries');
      assert.equal(items.length, 3);
      const route = 'admin/enquiries/' + items.find((e) => e.source === 'vehicle').id;
      for (const p of ['admin/enquiries', route])
        assert.equal((await fetch(app.origin + '/api/' + p)).status, 401);
      const item = await api(route);
      assert.equal(item.details.listing, id);
      const followUp = { status: 'contacted', note: 'Called', revision: item.revision };
      assert.equal(
        (
          await fetch(app.origin + '/api/' + route, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(followUp),
          })
        ).status,
        401,
      );
      assert.equal((await api(route, followUp)).history[0].note, 'Called');
      await api(route, followUp, 409);
      const vehicles = await api('vehicles');
      const [publicListing] = vehicles.filter((vehicle) => vehicle.id === id);
      assert.ok(publicListing);
      assert.equal(Number(publicListing.month_days), 30);
      assert.ok(Object.hasOwn(publicListing, 'manufacture_year'));
      assert.ok(Object.hasOwn(publicListing, 'serving_windows'));
      for (const field of ['owner_id', 'pickup_address', 'registration_number', 'equipment_notes', 'files']) {
        assert.ok(!Object.hasOwn(publicListing, field), 'Private listing field: ' + field);
      }
      const catalogue = JSON.stringify(vehicles);
      for (const secret of [
        'Demo Customer',
        receipt.reference,
        '9000000000',
        'Called',
        'owner_paise',
        'commission',
        'PRIVATE_RC',
      ])
        assert.ok(!catalogue.includes(secret));
      await exercise(t, api, id, item.id, bytes, app.origin);
      await t.test('Vehicle enquiry retries, booking handoff, current pricing and reservation lifecycle', async () => {
        const ops = (p, body, status) => api('admin/ops/' + p, body && { key: crypto.randomUUID(), ...body }, status);
        const lead = {
          turnstile: 'test', data: { ...vehicleQuery.data, name: 'Booking handoff QA',
            start: '2088-03-12', end: '2088-03-12' },
        };
        const submitLead = (body, requestKey = crypto.randomUUID()) => receive(db, async () => {}, requestKey, body);
        const receipt = await submitLead(lead);
        const retryKey = crypto.randomUUID();
        assert.deepEqual(await submitLead(lead, retryKey), receipt);
        await db.query("UPDATE moveon.enquiries SET created_at=now()-interval '6 minutes' WHERE reference=$1", [receipt.reference]);
        assert.deepEqual(await submitLead(lead, retryKey), receipt);
        await assert.rejects(submitLead({ ...lead, data: { ...lead.data, start: '2020-01-01' } }), { status: 422 });

        const [enquiry] = (await ops('enquiries?search=Booking+handoff+QA')).rows;
        const [customer] = (await ops('customers?id=' + enquiry.customer_id)).rows;
        assert.equal(customer.name, 'Booking handoff QA');
        assert.equal(customer.possible_duplicate, true);
        const [alert] = (await ops('notifications')).rows.filter((row) => row.reference === receipt.reference);
        assert.equal(alert.type, 'enquiry_created');
        assert.equal(alert.read, false);
        await ops('notifications', { id: alert.id });
        assert.equal((await ops('enquiries?id=' + enquiry.id)).rows[0].id, enquiry.id);

        const conversion = { action: 'create', enquiry_id: enquiry.id, revision: enquiry.revision };
        await ops('bookings', conversion, 409);
        for (const status of ['contacted', 'awaiting_owner_response', 'availability_confirmed']) {
          await ops('enquiries', { action: 'update', id: enquiry.id, revision: conversion.revision,
            status, note: 'Requested a same-day rental' });
          conversion.revision++;
        }
        await ops('bookings', { ...conversion, revision: enquiry.revision }, 409);
        await ops('bookings', { ...conversion, end: '2088-03-11' }, 422);
        assert.equal((await ops('enquiries?id=' + enquiry.id)).rows[0].status, 'availability_confirmed');

        const booking = await ops('bookings', conversion);
        const duplicate = await ops('bookings', conversion, 409);
        assert.equal(duplicate.fields.bookingId, booking.id);
        assert.equal((await ops('enquiries?id=' + enquiry.id)).rows[0].booking_id, booking.id);
        const calendar = async () => (await ops('calendar?window=2088-03-01&until=2088-03-31')).calendar;
        assert.equal((await calendar()).find((row) => row.id === booking.id).status, 'awaiting_confirmation');
        assert.ok(!(await calendar()).some((row) => row.id === enquiry.id));
        assert.equal((await db.query('SELECT count(*)::int AS count FROM moveon.reserved_days WHERE operation=$1', [booking.id])).rows[0].count, 0);
        const getBooking = async () => (await ops('bookings?id=' + booking.id)).rows[0];
        let current = await getBooking();
        await ops('bookings', { action: 'edit', id: booking.id, revision: current.revision,
          start: '2088-03-13', end: '2088-03-13', advance: '250', dueDate: '2088-03-12',
          reason: 'Customer changed dates and agreed an advance' });
        assert.equal((await calendar()).find((row) => row.id === booking.id).start, '2088-03-13');
        current = await getBooking();
        assert.equal(current.advance, 25000);
        assert.equal(current.dueDate, '2088-03-12');
        const oldRate = current.confirmation_rate;
        await db.query("UPDATE moveon.rates SET customer_paise=customer_paise+100 WHERE listing_id=$1 AND period='daily'", [id]);
        const confirm = { action: 'confirm', id: booking.id, revision: current.revision };
        assert.equal((await ops('bookings', { ...confirm, reviewedRate: oldRate }, 409)).fields.conflict, 'rate');
        current = await getBooking();
        assert.notEqual(current.confirmation_rate, oldRate);
        await ops('bookings', { ...confirm, reviewedRate: current.confirmation_rate });
        assert.equal((await calendar()).find((row) => row.id === booking.id).status, 'confirmed');
        assert.deepEqual((await calendar()).filter((row) => row.booking_id === booking.id)
          .map(({ status, start, end }) => [status, start, end]).sort(), [
          ['dropoff_buffer', '2088-03-14', '2088-03-16'],
          ['pickup_buffer', '2088-03-10', '2088-03-12'],
        ]);
        assert.equal((await getBooking()).advance, 25000);
        assert.equal((await getBooking()).dueDate, '2088-03-12');
        const quick = { action: 'create', confirmBooking: true, listing_id: id, period: 'daily',
          start: '2088-03-13', end: '2088-03-13', name: 'Calendar booking QA', phone: '+919000000042' };
        assert.match((await ops('bookings', quick, 409)).message, /Unavailable.*MOV-BKG/);
        assert.match((await ops('bookings', { ...quick, start: '2088-03-19', end: '2088-03-19' }, 409)).message, /Unavailable.*MOV-BKG/);
        assert.equal((await ops('customers?search=Calendar+booking+QA')).count, 0);
        assert.equal((await ops('bookings?search=Calendar+booking+QA')).count, 0);
        await ops('bookings', { action: 'cancel', id: booking.id, revision: (await getBooking()).revision,
          reason: 'Customer cancelled', cancellation: 'No fees' });
        const cancelledCalendarEntries = (await calendar()).filter((row) => row.id === booking.id || row.booking_id === booking.id);
        assert.deepEqual(cancelledCalendarEntries.map(({ status, cancelledBy }) => [status, cancelledBy]), [['cancelled', 'moveon']]);
        assert.equal((await db.query('SELECT count(*)::int AS count FROM moveon.reserved_days WHERE operation=$1', [booking.id])).rows[0].count, 0);
        const key = crypto.randomUUID();
        const replacement = await ops('bookings', { ...quick, key });
        assert.deepEqual(await ops('bookings', { ...quick, key }), replacement);
        assert.equal((await calendar()).find((row) => row.id === replacement.id).status, 'confirmed');
        assert.equal((await db.query('SELECT count(*)::int AS count FROM moveon.reserved_days WHERE operation=$1', [replacement.id])).rows[0].count, 7);
        const [replacementRow] = (await ops('bookings?id=' + replacement.id)).rows;
        await ops('bookings', { action: 'cancel', id: replacement.id, revision: replacementRow.revision,
          reason: 'Finished testing rebooking', cancellation: 'No fees' });

        await submitLead({ ...lead, data: { ...lead.data, name: 'Razorpay checkout QA', start: '2088-03-23', end: '2088-03-24' } });
        const [paymentEnquiry] = (await ops('enquiries?search=Razorpay+checkout+QA')).rows;
        await ops('enquiries', { action: 'update', id: paymentEnquiry.id, revision: paymentEnquiry.revision,
          status: 'contacted', note: 'Reviewed for online payment' });
        const pending = await ops('bookings', { action: 'create', enquiry_id: paymentEnquiry.id, revision: paymentEnquiry.revision + 1 });
        const [pendingDetails] = (await ops('bookings?id=' + pending.id)).rows;
        let link;
        const gateway = async (_path, data) => {
          link = { ...data, id: 'plink_qa23', short_url: 'https://rzp.io/i/checkoutQA', status: 'created' };
          return { ok: true, data: link };
        };
        await db.transaction((tx) => createCheckout(async (sql, ...args) => (await tx.query(sql, args)).rows,
          { id: pending.id, revision: pendingDetails.revision }, 'local:review', {}, gateway));
        const [hold] = (await calendar()).filter((row) => row.booking_id === pending.id);
        assert.deepEqual([hold.status, hold.start, hold.end], ['payment_hold', '2088-03-20', '2088-03-27']);
        const [pendingHeld] = (await ops('bookings?id=' + pending.id)).rows;
        assert.equal(pendingHeld.status, 'awaiting_confirmation');
        const attemptCancel = (gateway) => db.transaction((tx) => cancelBooking(
          async (sql, ...args) => (await tx.query(sql, args)).rows,
          { action: 'cancel', id: pending.id, revision: pendingHeld.revision, reason: 'Hold review', cancellation: 'No fees' },
          'local:review', {}, true, undefined, gateway));
        await assert.rejects(attemptCancel(async () => ({ ok: true, data: { id: link.id, status: 'paid' } })),
          { status: 409, message: /Razorpay link could not be closed/ });
        assert.ok((await calendar()).some((row) => row.booking_id === pending.id && row.status === 'payment_hold'));
        const payload = Buffer.from(JSON.stringify({ event: 'payment_link.paid', payload: {
          payment_link: { entity: { ...link, status: 'paid', amount_paid: link.amount } },
          payment: { entity: { id: 'pay_qa23', status: 'captured', amount: link.amount, currency: 'INR' } },
        } }));
        const secret = 'fixture webhook secret';
        const signature = createHmac('sha256', secret).update(payload).digest('hex');
        await assert.rejects(receiveRazorpay(db, payload, '0'.repeat(64), secret), { status: 401 });
        await receiveRazorpay(db, payload, signature, secret);
        await receiveRazorpay(db, payload, signature, secret);
        const [paid] = (await ops('bookings?id=' + pending.id)).rows;
        assert.equal(paid.status, 'confirmed');
        assert.equal(paid.balance, 0);
        assert.equal(paid.depositDue, 0);
        assert.equal(paid.entries.reduce((sum, entry) => sum + entry.amount, 0), link.amount);
        assert.equal(paid.razorpayCheckout.status, 'paid');
        const posted = (await ops('finance?search=pay_qa23')).rows;
        assert.equal(posted.length, 2);
        assert.equal(posted.reduce((sum, entry) => sum + entry.amount, 0), link.amount);
        assert.ok(posted.every((entry) => entry.method === 'Razorpay' && entry.status === 'received'
          && entry.gateway_status === 'paid' && entry.booking_reference === paid.reference));
        const verified = await ops('finance?financeView=customer');
        assert.equal(verified.financeTotal, link.amount);
        assert.ok(verified.rows.every((entry) => entry.transaction === 'pay_qa23'));
        await ops('finance', { id: pending.id, revision: paid.revision, kind: 'balance', status: 'received',
          amount: 1, reason: 'Duplicate manual receipt' }, 409);
        assert.equal((await calendar()).find((row) => row.id === pending.id).start, '2088-03-23');
        const extensionEnd = '2088-03-26';
        let extensionLink;
        const extend = (row, id) => db.transaction((tx) => createExtension(
          async (sql, ...args) => (await tx.query(sql, args)).rows,
          { id: row.id, revision: row.revision, end: extensionEnd }, 'local:review',
          async (_path, data) => {
            extensionLink = { ...data, id, short_url: 'https://rzp.io/i/extensionQA', status: 'created' };
            return { ok: true, data: extensionLink };
          }));
        const send = async (event, payment) => {
          const eventBody = Buffer.from(JSON.stringify({ event, payload: {
            payment_link: { entity: { ...extensionLink, ...(payment ? { status: 'paid', amount_paid: extensionLink.amount } : {}) } },
            ...(payment ? { payment: { entity: { id: payment, status: 'captured', amount: extensionLink.amount, currency: 'INR' } } } : {}),
          } }));
          return receiveRazorpay(db, eventBody, createHmac('sha256', secret).update(eventBody).digest('hex'), secret);
        };
        const reservedThrough = async () => (await db.query(
          'SELECT max(day)::text AS last FROM moveon.reserved_days WHERE operation=$1', [paid.id])).rows[0].last;
        const collision = await ops('calendar', { action: 'block', kind: 'owner', listing_id: paid.listing_id,
          start: '2088-03-29', end: '2088-03-29', reason: 'Competing drop-off day' });
        await assert.rejects(extend(paid, 'plink_nevercreated'), { status: 409, message: /Unavailable/ });
        assert.equal(await reservedThrough(), '2088-03-27');
        const [block] = (await db.query('SELECT revision FROM moveon.operations WHERE id=$1', [collision.id])).rows;
        await ops('calendar', { action: 'release', id: collision.id, revision: block.revision, reason: 'Continue extension test' });
        await extend(paid, 'plink_extendexpiry');
        assert.equal(extensionLink.amount, paid.rent);
        assert.equal((await ops('bookings?id=' + paid.id)).rows[0].end, '2088-03-24');
        assert.equal(await reservedThrough(), '2088-03-29');
        await send('payment_link.expired');
        assert.equal(await reservedThrough(), '2088-03-27');
        const [afterExpiry] = (await ops('bookings?id=' + paid.id)).rows;
        await extend(afterExpiry, 'plink_extendpaid');
        await send('payment_link.paid', 'pay_extendqa');
        await send('payment_link.paid', 'pay_extendqa');
        const [extended] = (await ops('bookings?id=' + paid.id)).rows;
        assert.equal(extended.status, 'confirmed');
        assert.equal(extended.end, extensionEnd);
        assert.equal(extended.rent, paid.rent * 2);
        assert.equal(extended.balance, 0);
        assert.equal(extended.entries.filter(({ transaction }) => transaction === 'pay_extendqa').length, 1);
        assert.equal(await reservedThrough(), '2088-03-29');
        await ops('bookings', { action: 'cancel', id: pending.id, revision: extended.revision,
          reason: 'Finished testing Razorpay', cancellation: 'No fees' });
        const cancelled = (await ops('bookings?id=' + pending.id)).rows[0];
        for (const [index, entry] of cancelled.entries.entries()) {
          await ops('finance', { id: pending.id, revision: cancelled.revision + index,
            kind: entry.kind === 'deposit' ? 'deposit_refund' : 'refund', original: entry.id,
            amount: entry.amount / 100, date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(),
            method: 'UPI', transaction: 'refund-' + index, payer: 'Moveon', recipient: 'Customer', reason: 'QA cleanup' });
        }
        await submitLead({ ...lead, data: { ...lead.data, name: 'Unpaid payment link QA', start: '2088-03-23', end: '2088-03-24' } });
        const [unpaidEnquiry] = (await ops('enquiries?search=Unpaid+payment+link+QA')).rows;
        await ops('enquiries', { action: 'update', id: unpaidEnquiry.id, revision: unpaidEnquiry.revision,
          status: 'contacted', note: 'Reviewed for online payment' });
        const unpaid = await ops('bookings', { action: 'create', enquiry_id: unpaidEnquiry.id, revision: unpaidEnquiry.revision + 1 });
        const [unpaidDetails] = (await ops('bookings?id=' + unpaid.id)).rows;
        let cancelledLink;
        await db.transaction((tx) => createCheckout(async (sql, ...args) => (await tx.query(sql, args)).rows,
          { id: unpaid.id, revision: unpaidDetails.revision }, 'local:review', {},
          async (_path, data) => {
            cancelledLink = { ...data, id: 'plink_cancelqa', short_url: 'https://rzp.io/i/cancelQA', status: 'created' };
            return { ok: true, data: cancelledLink };
          }));
        const [unpaidHeld] = (await ops('bookings?id=' + unpaid.id)).rows;
        await db.transaction((tx) => cancelBooking(async (sql, ...args) => (await tx.query(sql, args)).rows,
          { action: 'cancel', id: unpaid.id, revision: unpaidHeld.revision, reason: 'Unpaid link', cancellation: 'Booking withdrawn' },
          'local:review', {}, true, undefined, async (path) => {
            assert.equal(path, '/plink_cancelqa/cancel');
            return { ok: true, data: { id: 'plink_cancelqa', status: 'cancelled' } };
          }));
        const [closed] = (await ops('bookings?id=' + unpaid.id)).rows;
        assert.equal(closed.status, 'cancelled');
        assert.equal(closed.razorpayCheckout.status, 'cancelled');
        assert.ok(!(await calendar()).some((row) => row.booking_id === unpaid.id && row.status === 'payment_hold'));
        const late = Buffer.from(JSON.stringify({ event: 'payment_link.paid', payload: {
          payment_link: { entity: { ...cancelledLink, status: 'paid', amount_paid: cancelledLink.amount } },
          payment: { entity: { id: 'pay_lateqa', status: 'captured', amount: cancelledLink.amount, currency: 'INR' } },
        } }));
        const lateSignature = createHmac('sha256', secret).update(late).digest('hex');
        await receiveRazorpay(db, late, lateSignature, secret);
        await receiveRazorpay(db, late, lateSignature, secret);
        const lateReceipts = (await ops('finance?search=pay_lateqa')).rows;
        assert.equal(lateReceipts.length, 2);
        assert.equal(lateReceipts.reduce((sum, entry) => sum + entry.amount, 0), cancelledLink.amount);
        assert.ok(lateReceipts.every((entry) => entry.gateway_status === 'needs_review' && entry.booking_status === 'cancelled'));
        assert.ok(!(await calendar()).some((row) => row.id === unpaid.id && row.status === 'confirmed'));
        for (const [index, entry] of lateReceipts.entries()) {
          await ops('finance', { id: unpaid.id, revision: closed.revision + index,
            kind: entry.kind === 'deposit' ? 'deposit_refund' : 'refund', original: entry.id,
            amount: entry.amount / 100, date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(),
            method: 'Razorpay', transaction: 'refund-late-' + entry.kind, payer: 'Moveon', recipient: 'Customer', reason: 'QA cleanup' });
        }
      });
      d = await api(path);
      await action('inactive');
      await api('enquiries', { ...vehicleQuery, data: { ...vehicleQuery.data, message: 'Changed' } }, 409);
      await blocked();
    },
  );
  await t.test('Archive allows document removal', async () => {
    await action('archived');
    await action('delete_documents', { confirmed: true });
  });
  await t.test(
    'Cleanup purges only abandoned sessions older than 48 hours, including raw and verified files',
    async () => {
      await begin();
      const raw = await upload('documents', false),
        done = await upload('photos');
      await db.query(
        "UPDATE moveon.upload_sessions SET created_at=now()-interval '49 hours',expires_at=now()-interval '48 hours'",
      );
      await begin();
      const fresh = await upload('documents');
      const kept = (await db.query('SELECT private_key FROM moveon.files WHERE deleted_at IS NULL')).rows;
      assert.ok(kept.length >= 7);
      assert.equal((await cleanupAbandoned(db, storage)).slots, 2);
      for (const key of [raw.uploadId + '.raw', done.uploadId + '.jpg'])
        await assert.rejects(access(filePath(key)), { code: 'ENOENT' });
      for (const f of kept) await access(filePath(f.private_key));
      assert.deepEqual(await readFile(filePath(fresh.uploadId + '.raw')), bytes);
      assert.equal((await cleanupAbandoned(db, storage)).slots, 0);
    },
  );
  await t.test('Archiving also allows confirmed removal of an actual document', async () => {
    const route = 'admin/requests/' + other;
    let detail = await api(route);
    const proof = detail.files.find((f) => f.kind === 'document');
    for (const action of ['rejected', 'archived'])
      detail = await api(route, { action, revision: detail.listing.revision, reason: 'Declined' });
    await api(
      route,
      { action: 'delete_documents', revision: detail.listing.revision, confirmed: false },
      422,
    );
    await access(filePath(proof.id + '.raw'));
    await api(route, { action: 'delete_documents', revision: detail.listing.revision, confirmed: true });
    await assert.rejects(access(filePath(proof.id + '.raw')), { code: 'ENOENT' });
  });
  await t.test('Simplified owner correction preserves private files and admin rental terms', async () => {
    await begin();
    const fixture = submission();
    const registration = {
      submissionVersion: 2,
      owner: fixture.owner,
      vehicle: {
        ...Object.fromEntries(Object.entries(fixture.vehicle).filter(([key]) => registrationVehicleFields.includes(key))),
        title: 'Simplified correction QA', manufacture_year: 2020, preferred_periods: ['daily'], available_from: '2088-03-12',
      },
      rates: { daily: fixture.rates.daily },
      consents: fixture.consents,
      photos: [],
      documents: [{ ...(await upload('documents')), document_type: 'passport' }],
    };
    for (let i = 0; i < 3; i++) registration.photos.push({ ...(await upload('photos')), cover: i === 0 });
    const unsupported = await api('listings', {
      data: { ...registration, owner: { ...registration.owner, city: 'Unserved district' } },
      turnstile: 'test',
    }, 422);
    assert.ok(unsupported.fields['owner.city']);
    const { reference } = await api('listings', { data: registration, turnstile: 'test' });
    const record = (await api('admin/requests')).find((row) => row.reference === reference);
    const route = 'admin/requests/' + record.id;
    const specs = await api('admin/specifications/' + record.id);
    await begin();
    let detail = await api(route, {
      action: 'specifications', revision: specs.revision, reason: 'Set pickup separately from the owner address', session,
      data: { vehicle: { ...specs.vehicle, pickup_address: 'Admin pickup location', deposit_paise: 500000 },
        rates: specs.rates, documents: specs.documents, photos: specs.photos },
    });
    detail = await api(route, { action: 'under_review', revision: detail.listing.revision });
    detail = await api(route, { action: 'more_info_required', revision: detail.listing.revision, reason: 'Clarify the summary' });
    const view = await correction(detail.editToken, 'open', {}, 200, record.id);
    assert.equal(view.submissionVersion, 2);
    await api('admin/ops/locations', { key: crypto.randomUUID(), name: 'Madurai', state: 'Tamil Nadu', status: 'active', accepts: 'yes' });
    await begin();
    await correction(detail.editToken, 'submit', { revision: view.revision, turnstile: 'test', data: {
      owner: { ...view.owner, city: 'Madurai' }, consents: fixture.consents, rates: view.rates, photos: view.photos, documents: view.documents,
      vehicle: { ...registration.vehicle, summary: 'Revised kitchen summary' },
    } }, 200, record.id);
    const result = await api(route);
    assert.equal(result.listing.summary, 'Revised kitchen summary');
    assert.equal(result.owner.city, 'Madurai');
    assert.equal(result.listing.pickup_address, 'Admin pickup location');
    assert.equal(Number(result.listing.deposit_paise), 500000);
    assert.ok(result.files.some((file) => file.document_type === 'passport'));
  });
});
