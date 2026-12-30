import { verify } from './verify.mjs';

const url = process.env.SUPABASE_DEV_DATABASE_URL?.trim();
if (!url) throw new Error('Set SUPABASE_DEV_DATABASE_URL to an empty Supabase development database.');
await verify(url, { supabase: true });
