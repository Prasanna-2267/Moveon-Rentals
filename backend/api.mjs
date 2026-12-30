import { reviewPrice } from './partner-pricing.mjs';
import { rights } from './operations.mjs';
import { directory } from './directory.mjs';
import { receive } from './enquiries.mjs';
import { ownerCorrections } from './corrections.mjs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { ensure, RequestError } from './errors.mjs';
import { createSubmit, cityDirectory } from './submissions.mjs';
import { createUploads, hash } from './uploads.mjs';
import { marketplace } from './marketplace.mjs';
import { postalLookup } from './postal-lookup.mjs';
import { receiveRazorpay } from './razorpay.mjs';
import { customerAgreement, customerBlockedDates, customerCheckout, customerExtension } from './customer-checkout.mjs';
import { partnerRoutes } from './partner.mjs';
import { createRateLimiter } from './rate-limits.mjs';
import { turnstileVerifier } from './turnstile.mjs';

async function readBytes(req, limit) {
  const parts = [];
  let total = 0;
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    total += part.length;
    ensure(total <= limit, 413, 'Request too large.');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

async function json(req, maxBytes = req.url.startsWith('/api/admin/ops/') ? 15 * 1024 * 1024 : 128 * 1024) {
  ensure(req.headers['content-type']?.split(';')[0] === 'application/json', 415);
  const bytes = await readBytes(req, maxBytes);
  let body;
  try {
    body = JSON.parse(bytes.toString());
  } catch {
    throw new RequestError(400, 'Expected JSON.');
  }
  ensure(body && typeof body === 'object' && !Array.isArray(body));
  return body;
}

export async function createApiHandler({ db, storage, challenge = turnstileVerifier(), auth, lookup = postalLookup, partnerIdentity, testCheckout = false }) {
  const uploads = createUploads(db, storage, challenge);
  const cities = await cityDirectory();
  const correct = ownerCorrections({ db, storage, challenge, cities, lookup });
  const submit = await createSubmit(db, challenge, cities, lookup);
  const limits = createRateLimiter(db);
  const market = marketplace({ db, storage, auth, json, limits });
  const partner = partnerRoutes({ db, storage, auth, readJson: json, limits, identity: partnerIdentity });
  async function dispatch(req, res, context) {
    const { headers, url, method } = req;
    const path = new URL(url, 'http://localhost').pathname;
    const ip = context?.http?.sourceIp || req.socket.remoteAddress;
    const bearer = /^Bearer ([a-f0-9]{64})$/.exec(headers.authorization ?? '')?.[1];
    const credential = bearer ? hash(bearer).toString('hex') : null;
    limits.request(ip, method, path);
    if (url === '/api/webhooks/razorpay' && method === 'POST') {
      return receiveRazorpay(db, await readBytes(req, 128 * 1024), headers['x-razorpay-signature']);
    }
    ensure(/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(headers.host ?? ''), 403);
    ensure(!headers.origin || headers.origin === 'http://' + headers.host, 403);
    const blockedVehicle = /^\/api\/checkout\/blocked\/([^/]+)$/.exec(url)?.[1];
    if (method === 'GET' && blockedVehicle) {
      return customerBlockedDates(db, blockedVehicle);
    }
    const agreementReference = /^\/api\/checkout\/rentals\/(MOV-BKG-\d{1,20})\/agreement$/.exec(url)?.[1];
    if (method === 'GET' && agreementReference) {
      if (credential) limits.local(credential, 'customer-agreement', 20);
      return customerAgreement(db, storage, headers, agreementReference, res, testCheckout);
    }
    const extension = /^\/api\/checkout\/rentals\/(MOV-BKG-\d{1,20})\/extension\/(quote|pay)$/.exec(url);
    if (method === 'POST' && extension) {
      if (credential && extension[2] === 'quote') limits.local(credential, 'customer-extension-quote', 30);
      return customerExtension(db, extension[2], headers, extension[1], await json(req), testCheckout, limits);
    }
    const checkout = /^\/api\/checkout\/(availability|test-payment|rentals)$/.exec(url)?.[1];
    if (checkout && method === (checkout === 'rentals' ? 'GET' : 'POST')) {
      if (credential && checkout === 'rentals') limits.local(credential, 'customer-rentals', 60);
      return customerCheckout(db, checkout, headers, method === 'POST' ? await json(req) : null, testCheckout);
    }
    const visit = /^\/api\/vehicles\/([0-9a-f-]{36})\/visit$/.exec(path);
    if (visit && method === 'POST') {
      limits.local(ip, 'vehicle-visit', 120);
      const body = await json(req);
      ensure(typeof body.visitor === 'string' && /^[0-9a-f-]{36}$/.test(body.visitor), 422);
      await db.query(`INSERT INTO moveon.vehicle_visits(listing_id,visitor)
        SELECT id,$2 FROM moveon.listings WHERE id=$1 AND status='published' AND deleted_at IS NULL
        ON CONFLICT DO NOTHING`, [visit[1], body.visitor]);
      return {};
    }
    const pricing = /^\/api\/admin\/price-requests\/([0-9a-f-]{36})$/.exec(path);
    if (pricing) {
      const { admin } = auth.authenticate(req);
      limits.admin(admin, method, 'price-requests');
      const permissions = await rights(async (sql,...args) => (await db.query(sql,args)).rows, admin);
      ensure(permissions.includes('vehicles') && permissions.includes('finance'), 403);
      if (method === 'GET') return (await db.query('SELECT * FROM moveon.price_requests WHERE listing_id=$1 ORDER BY created_at DESC', [pricing[1]])).rows;
      ensure(permissions.includes('recordFinance'), 403);
      if (method === 'POST') return reviewPrice(db, admin, pricing[1], await json(req));
    }
    if (url.startsWith('/api/partner/') || url.startsWith('/api/admin/partner-invoices/')) return partner(req, res);
    if (url === '/api/directory' && method === 'GET') return directory(db);
    if (method === 'GET' && url.startsWith('/api/postal-lookup?')) {
      return lookup(new URL(url, 'http://localhost').searchParams.get('pin'));
    }
    if (url === '/api/auth/provider' && method === 'GET')
      return { provider: auth.provider, configured: auth.configured };
    if (url === '/api/auth/google/start' && method === 'GET' && auth.provider === 'google') {
      return auth.start(res, db, headers['sec-fetch-site']);
    }
    if (url.startsWith('/api/auth/google/callback') && method === 'GET' && auth.provider === 'google') {
      return auth.callback(new URL(url, 'http://localhost').searchParams, res, db);
    }
    if (url === '/api/local-login' && method === 'POST' && auth.provider === 'local') {
      return auth.login(await json(req), res, db);
    }
    if (url === '/api/enquiries' && method === 'POST') {
      await limits.sweep();
      return receive(db, challenge, headers['idempotency-key'], await json(req),
        (tx) => limits.shared('enquiries', ip, 10, tx));
    }
    if (url === '/api/admin/submit-draft' && method === 'POST') {
      const { admin } = auth.authenticate(req);
      limits.admin(admin, method, 'submit-draft');
      const access = await rights(async (sql, ...args) => (await db.query(sql, args)).rows, admin);
      ensure(
        ['vehicles', 'finance', 'owners', 'documents'].every((k) => access.includes(k)),
        403,
      );
      const body = await json(req);
      ensure(body.draft?.id, 422);
      return submit(
        /^Bearer ([0-9a-f]{64})$/.exec(headers.authorization ?? '')?.[1],
        headers['idempotency-key'],
        body,
        { ...body.draft, admin },
      );
    }
    if (url.startsWith('/api/admin/') || url.startsWith('/api/vehicles')) return market(req, res);
    const correction = /^\/api\/corrections\/([^/]+)\/(open|photo|submit)$/.exec(url);
    if (correction && method === 'POST') {
      const body = await json(req);
      if (typeof body.token === 'string' && /^[a-f0-9]{64}$/.test(body.token)) {
        limits.local(hash(body.token).toString('hex'), 'correction-' + correction[2],
          { open: 20, photo: 60, submit: 10 }[correction[2]]);
      }
      return correct(correction[1], correction[2], body, bearer, res);
    }
    const put = /^\/local-uploads\/([a-f0-9]{64})$/.exec(url);
    if (put && method === 'PUT') {
      return uploads.put(put[1], headers['content-type'], Number(headers['content-length']), (n) =>
        readBytes(req, n),
      );
    }
    ensure(method === 'POST' && ['/api/upload-sessions', '/api/uploads/presign', '/api/uploads/verify', '/api/listings'].includes(path), 404, 'Not found.');
    const body = await json(req);
    if (path === '/api/upload-sessions') {
      await limits.sweep();
      return uploads.begin(body.turnstile, () => limits.shared('upload-sessions', ip, 10));
    }
    if (path === '/api/listings') return submit(bearer, headers['idempotency-key'], body, undefined, async (tx, sessionId) => {
      await limits.shared('listings-ip', ip, 15, tx);
      await limits.shared('listings-session', sessionId, 3, tx);
    });
    if (credential) limits.local(credential, path, 60);
    return path === '/api/uploads/presign' ? uploads.presign(bearer, body) : uploads.verify(bearer, body.id);
  }
  return async (req, res, context) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await dispatch(req, res, context);
      res.end(Buffer.isBuffer(result) ? result : JSON.stringify(result));
    } catch (error) {
      req.resume();
      if (error instanceof RequestError) {
        res.statusCode = error.status;
        if (error.status === 429 && error.fields?.retryAfter) res.setHeader('Retry-After', String(error.fields.retryAfter));
        res.end(JSON.stringify({ message: error.message, fields: error.status === 429 ? undefined : error.fields }));
        return;
      }
      const conflict = error.code === '23505';
      const invalid = /^(22|23)/.test(error.code);
      res.statusCode = conflict ? 409 : invalid ? 422 : 500;
      if (!invalid) console.error('Listing request failed', error.code ?? error.name);
      res.end(
        JSON.stringify({
          message: invalid ? 'Check your details and uploads.' : 'Request failed. Please retry.',
        }),
      );
    }
  };
}

export async function listen(options) {
  const server = createServer(await createApiHandler(options));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}
