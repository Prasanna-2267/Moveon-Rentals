import { createHash } from 'node:crypto';
import { RequestError } from './errors.mjs';

const minute = 60;
const longWindow = 10 * minute;

const publicReads = [
  [/^\/api\/vehicles$/, 'catalogue', 120],
  [/^\/api\/vehicles\/photos\/[^/]+$/, 'photo', 240],
  [/^\/api\/directory$/, 'directory', 120],
  [/^\/api\/postal-lookup$/, 'postal', 30],
  [/^\/api\/checkout\/(?:blocked\/[^/]+)$/, 'blocked', 60],
  [/^\/api\/checkout\/rentals$/, 'rentals', 120],
  [/^\/api\/checkout\/rentals\/[^/]+\/agreement$/, 'agreement', 60],
  [/^\/api\/(?:partner\/)?auth\/provider$/, 'auth-provider', 120],
  [/^\/api\/(?:partner\/)?auth\/google\/start$/, 'oauth-start', 30],
  [/^\/api\/(?:partner\/)?auth\/google\/callback$/, 'oauth-callback', 60],
];

const publicWrites = [
  [/^\/api\/(?:local-login|partner\/auth\/test-login)$/, 'local-login', 120],
  [/^\/api\/checkout\/test-payment$/, 'test-payment', 20],
  [/^\/api\/enquiries$/, 'enquiry-attempt', 30],
  [/^\/api\/upload-sessions$/, 'upload-session-attempt', 30],
  [/^\/api\/uploads\/presign$/, 'presign', 120],
  [/^\/api\/uploads\/verify$/, 'verify', 120],
  [/^\/api\/listings$/, 'listing-attempt', 30],
  [/^\/api\/corrections\/[^/]+\/open$/, 'correction-open', 120],
  [/^\/api\/corrections\/[^/]+\/photo$/, 'correction-photo', 240],
  [/^\/api\/corrections\/[^/]+\/submit$/, 'correction-submit', 60],
  [/^\/api\/checkout\/availability$/, 'availability', 60],
  [/^\/api\/checkout\/rentals\/[^/]+\/extension\/quote$/, 'extension-quote', 60],
  [/^\/api\/checkout\/rentals\/[^/]+\/extension\/pay$/, 'extension-pay-attempt', 20],
  [/^\/api\/(?:admin|partner)\/logout$/, 'logout', 30],
  [/^\/api\/webhooks\/razorpay$/, 'razorpay', 120],
];

function throttled(retryAfter) {
  throw new RequestError(429, 'Too many requests. Try again shortly.', { retryAfter });
}

export function createRateLimiter(db) {
  const buckets = new Map();
  let nextSweep = 0;
  let nextDatabaseSweep = 0;

  function local(scope, route, max) {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [key, bucket] of buckets) if (bucket.until <= now) buckets.delete(key);
      nextSweep = now + 30_000;
    }
    const key = route + ':' + scope;
    let bucket = buckets.get(key);
    if (!bucket || bucket.until <= now) {
      if (buckets.size >= 20_000 && !bucket) throttled(minute);
      bucket = { until: now + 1000 * minute, used: 0 };
      buckets.set(key, bucket);
    }
    if (bucket.used >= max) throttled(Math.ceil((bucket.until - now) / 1000));
    bucket.used++;
  }

  async function shared(route, scope, max, tx = db) {
    const bucket = createHash('sha256').update(route + ':' + scope).digest('hex');
    const { rows: [result] } = await tx.query(`
      INSERT INTO moveon.rate_limits AS r (bucket, used, expires_at)
      VALUES ($1, 1, clock_timestamp() + $3::int * interval '1 second')
      ON CONFLICT (bucket) DO UPDATE SET
        used = CASE WHEN r.expires_at <= clock_timestamp() THEN 1 ELSE r.used + 1 END,
        expires_at = CASE WHEN r.expires_at <= clock_timestamp() THEN EXCLUDED.expires_at ELSE r.expires_at END
      WHERE r.expires_at <= clock_timestamp() OR r.used < $2
      RETURNING used`, [bucket, max, longWindow]);
    if (!result) {
      const { rows: [current] } = await tx.query(`
        SELECT greatest(1,ceil(extract(epoch FROM expires_at-clock_timestamp())))::int AS seconds
        FROM moveon.rate_limits WHERE bucket=$1`, [bucket]);
      throttled(current?.seconds ?? 1);
    }
  }

  async function sweep() {
    const now = Date.now();
    if (now < nextDatabaseSweep) return;
    nextDatabaseSweep = now + 15 * 60_000;
    await db.query(`DELETE FROM moveon.rate_limits WHERE bucket IN (
      SELECT bucket FROM moveon.rate_limits WHERE expires_at < clock_timestamp() - interval '1 day'
      ORDER BY expires_at LIMIT 1000 FOR UPDATE SKIP LOCKED)`).catch(() => {});
  }

  return {
    local,
    shared,
    sweep,
    request(ip, method, path) {
      const rule = (method === 'GET' ? publicReads : method === 'POST' ? publicWrites : [])
        .find(([pattern]) => pattern.test(path));
      if (rule) local(ip, method + ':' + rule[1], rule[2]);
      else if (method === 'PUT' && path.startsWith('/local-uploads/')) local(ip, 'local-uploads', 120);
      else if (/^\/api\/(?:admin|partner)\//.test(path)) local(ip, 'authenticated-api-attempt', 900);
    },
    admin(id, method, route, exporting = false) {
      const group = route.split('/').slice(0, route.startsWith('ops/') ? 2 : 1).join('/');
      if (exporting) local(id, 'admin-export:' + group, 120);
      else if (route === 'ops/view' || route.startsWith('documents/') || route.startsWith('partner-invoices/file/')) {
        local(id, 'admin-file', 60);
      } else local(id, 'admin:' + method + ':' + group, method === 'GET' ? 240 : 120);
    },
  };
}
