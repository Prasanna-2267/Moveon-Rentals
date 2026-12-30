// Database drivers are loaded by the backend based on the selected development target.
import { readFile } from 'node:fs/promises';
import { requireLocal } from './local-only.mjs';

export async function connectDatabase(connectionString, localPath) {
  if (!connectionString) {
    requireLocal();
    const { PGlite } = await import('@electric-sql/pglite');
    return new PGlite(localPath);
  }
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.hostname.endsWith('.neon.tech') || url.hostname.includes('-pooler.')) {
    throw new Error('Use a direct Neon development endpoint, not a pooled connection');
  }
  const { Client } = await import('pg');
  const client = new Client({
    host: url.hostname, port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1)),
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    ssl: { rejectUnauthorized: true }, enableChannelBinding: true, connectionTimeoutMillis: 15000,
  });
  await client.connect();
  return directConnection(client);
}

export async function connectSupabase(connectionString, { pooled = false } = {}) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('Set SUPABASE_DEV_DATABASE_URL to the Supabase PostgreSQL URI.');
  }
  const direct = /^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname);
  const session = /^aws-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !(direct || session) ||
      (url.port && url.port !== '5432') || !url.username || !url.password || url.pathname.length < 2) {
    throw new Error('Use a Supabase direct or session-pooler PostgreSQL URI on port 5432.');
  }

  const { Client, Pool, types } = await import('pg');
  const ca = await readFile(new URL('./supabase-root-2021.crt', import.meta.url), 'utf8');
  const config = {
    host: url.hostname,
    port: 5432,
    database: decodeURIComponent(url.pathname.slice(1)),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: { ca, rejectUnauthorized: true },
    connectionTimeoutMillis: 15000,
    types: {
      getTypeParser(id, format) {
        if (format !== 'binary' && id === types.builtins.DATE) return String;
        if (format !== 'binary' && id === types.builtins.INT8) return safeInteger;
        return types.getTypeParser(id, format);
      },
    },
  };
  if (!pooled) {
    const client = new Client(config);
    await client.connect();
    return directConnection(client);
  }

  const pool = new Pool({ ...config, max: 4 });
  pool.on('error', (error) => console.error('Idle Supabase connection failed', error.code ?? 'unknown'));
  return {
    query: (sql, params) => pool.query(sql, params),
    async transaction(work) {
      const client = await pool.connect();
      try {
        return await inTransaction(client, work);
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

function safeInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : value;
}

async function inTransaction(client, work) {
  await client.query('BEGIN');
  try {
    const value = await work(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Database rollback failed', rollbackError.code ?? 'unknown');
    }
    throw error;
  }
}

// One dedicated client per command. Queue transactions so BEGIN/COMMIT never interleave.
export function directConnection(client) {
  let tail = Promise.resolve();
  return {
    exec: sql => client.query(sql),
    query: (sql, params) => client.query(sql, params),
    transaction(work) {
      const result = tail.then(() => inTransaction(client, work));
      tail = result.catch(() => {});
      return result;
    },
    close: () => tail.then(() => client.end()),
  };
}

export { applyMigrations, migrate } from '../database/migrations.mjs';
