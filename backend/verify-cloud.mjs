import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connectSupabase } from './database.mjs';
import { r2StorageAdapter } from './r2-storage.mjs';

async function checkSupabase() {
  const db = await connectSupabase(process.env.SUPABASE_DEV_DATABASE_URL, { pooled: true });
  try {
    const { rows: [result] } = await db.query(`SELECT 1 AS connected, to_regnamespace('moveon') IS NOT NULL AS initialized`);
    assert.equal(result.connected, 1);
    console.log('Supabase read-only connection passed. Moveon schema present:', result.initialized);
  } finally {
    await db.close();
  }
}

async function checkR2() {
  const storage = r2StorageAdapter();
  const upload = randomUUID() + '.jpg';
  const published = randomUUID() + '.jpg';
  const evidence = randomUUID();
  const bytes = Buffer.from('Moveon R2 connection check');
  let failure;
  try {
    await storage.create(upload, bytes);
    assert.deepEqual(await storage.read(upload), bytes);
    await storage.publish(upload, published);
    assert.deepEqual(await storage.publicPhoto(published), bytes);
    await storage.createEvidence(evidence, bytes, 'application/octet-stream');
    assert.deepEqual(await storage.readEvidence(evidence), bytes);
  } catch (error) {
    failure = error;
  }
  try {
    const cleanup = await Promise.allSettled([
      storage.removePrivate(upload), storage.withdraw(published), storage.removeEvidence(evidence),
    ]);
    const failed = cleanup.find((result) => result.status === 'rejected');
    if (failed) {
      console.error('R2 smoke-test cleanup failed for keys:', upload, published, evidence);
      throw failed.reason;
    }
    if (failure) throw failure;
    const missing = (error) => error.$metadata?.httpStatusCode === 404;
    await Promise.all([
      assert.rejects(storage.read(upload), missing),
      assert.rejects(storage.publicPhoto(published), missing),
      assert.rejects(storage.readEvidence(evidence), missing),
    ]);
  } finally {
    storage.close();
  }
  console.log('R2 create, read, copy, and delete passed for temporary objects.');
}

const checks = { Supabase: checkSupabase, R2: checkR2 };
await Promise.all(Object.entries(checks).map(async ([name, check]) => {
  try {
    await check();
  } catch (error) {
    console.error(name + ' verification failed:', error.code ?? error.name, error.$metadata?.httpStatusCode ?? '');
    process.exitCode = 1;
  }
}));
