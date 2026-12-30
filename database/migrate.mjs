import { connectDatabase, connectSupabase, migrate } from '../backend/database.mjs';
import { fileURLToPath } from 'node:url';

const local = process.argv.includes('--local');
const supabase = process.argv.includes('--supabase');
if (local && supabase) throw new Error('Choose one migration target.');
const url = process.env.NEON_DEV_DATABASE_URL?.trim();
if (!local && !supabase && !url) throw new Error('Choose --supabase, --local, or set NEON_DEV_DATABASE_URL.');
let db;
if (local) db = await connectDatabase(undefined, fileURLToPath(new URL('../backend/.pglite', import.meta.url)));
else if (supabase) db = await connectSupabase(process.env.SUPABASE_DEV_DATABASE_URL);
else db = await connectDatabase(url);
try {
  const applied = await migrate(db);
  console.log(local ? 'PGlite' : supabase ? 'Supabase' : 'Neon', applied.length ? applied : 'No pending migrations');
} finally {
  await db.close();
}
