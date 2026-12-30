import { verify } from './verify.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectDatabase, migrate } from '../database.mjs';
import { postalLookup } from '../postal-lookup.mjs';

await test('PIN lookup returns the state without requiring a postal district', async () => {
  await assert.rejects(postalLookup('../invalid'), { status: 422 });
  const result = await postalLookup('600034', async (url) => {
    assert.match(url, /\/600034$/);
    return Response.json([{ PostOffice: [{ State: 'Tamil Nadu', District: 'Chennai', Block: 'Chennai' }] }]);
  });
  assert.deepEqual(result, { state: 'Tamil Nadu' });
  assert.deepEqual(await postalLookup('600089', async () =>
    Response.json([{ PostOffice: [{ State: 'Tamil Nadu' }] }])), { state: 'Tamil Nadu' });
  await assert.rejects(postalLookup('600039', async () => Response.json([{ PostOffice: null }])), { status: 404 });
  await assert.rejects(postalLookup('600034', async () => new Response('', { status: 503 })), { status: 503 });
});

await test('Migrate commits once and skips unchanged SQL on rerun', async () => {
  const db = await connectDatabase();
  try {
    const applied = await migrate(db);
    assert.deepEqual(applied, ['001_listings.sql','002_workflow.sql','003_uploads.sql','004_admin.sql','005_corrections.sql','006_enquiries.sql','007_operations.sql','008_enquiry_statuses.sql','009_dashboard_completion.sql','010_r2_evidence.sql','011_publication_draft.sql','012_enquiry_retry_keys.sql','013_listing_registration.sql','014_booking_checkout.sql','015_service_locations.sql','016_partner_invoices.sql','017_listing_tracking.sql','018_booking_extensions.sql','019_rate_limits.sql']);
    const ledger = async () => (await db.query('SELECT * FROM public.moveon_migrations ORDER BY filename')).rows;
    const rows = await ledger();
    assert.deepEqual(rows.map(({ filename }) => filename), applied);
    assert.deepEqual(await migrate(db), []);
    assert.deepEqual(await ledger(),rows);
  } finally { await db.close(); }
});
await verify();
