import {finishRemovals} from './retention.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase, connectSupabase, migrate } from './database.mjs';
import { localStorageAdapter } from './storage.mjs';
import { testTurnstile } from './turnstile.mjs';
import { requireLocal } from './local-only.mjs';
import { listen } from './api.mjs';
import { localAdminAuth } from './admin-auth.mjs';

export async function startLocal(
  root = fileURLToPath(new URL('.', import.meta.url)),
  challenge = testTurnstile(),
  auth = localAdminAuth(),
  { cloud = false, lookup, partnerIdentity, testCheckout = !cloud } = {},
) {
  requireLocal();
  const db = cloud
    ? await connectSupabase(process.env.SUPABASE_DEV_DATABASE_URL, { pooled: true })
    : await connectDatabase(undefined, join(root, '.pglite'));
  let storage;
  async function closeResources() {
    storage?.close?.();
    await db.close();
  }
  try {
    if (cloud) {
      const { rows: [schema] } = await db.query(`SELECT to_regclass('moveon.evidence') AS evidence`);
      if (!schema.evidence || !(await db.query(
        "SELECT 1 FROM public.moveon_migrations WHERE filename='020_partner_pricing_visits.sql'",
      )).rowCount) throw new Error('Apply the Supabase development migrations before starting dev:cloud.');
      const { r2StorageAdapter } = await import('./r2-storage.mjs');
      storage = r2StorageAdapter();
    } else {
      await migrate(db);
      storage = await localStorageAdapter(join(root, '.storage'));
    }
    await finishRemovals(db,storage);
    const server = await listen({ db, storage, challenge, auth, lookup, partnerIdentity, testCheckout: !cloud && testCheckout });
    return {
      db,
      origin: 'http://127.0.0.1:' + server.address().port,
      async close() {
        await new Promise((resolve) => server.close(resolve));
        await closeResources();
      },
    };
  } catch (error) {
    await closeResources();
    throw error;
  }
}
