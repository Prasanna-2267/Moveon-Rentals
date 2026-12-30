import assert from 'node:assert/strict';
import test from 'node:test';
import { googleAdminAuth } from '../google-auth.mjs';

function response() {
  return {
    statusCode: 200,
    headers: new Map(),
    setHeader(name, value) {
      this.headers.set(name.toLowerCase(), value);
    },
  };
}

function database() {
  const calls = [];
  return {
    calls,
    async transaction(work) {
      return work({
        async query(sql, values = []) {
          calls.push({ sql, values });
          return { rows: [] };
        },
      });
    },
  };
}

function begin(auth) {
  const res = response();
  auth.start(res);
  const location = new URL(res.headers.get('location'));
  return { state: location.searchParams.get('state'), location };
}

test('One-click local admin requires same-origin navigation and skips Google', async () => {
  const auth = googleAdminAuth({
    testSignIn: true,
    clientId: '',
    clientSecret: '',
    redirectUri: '',
    allowedEmails: '',
    fetchImpl: () => assert.fail('Test sign-in contacted Google'),
  });
  const db = database();
  assert.throws(() => auth.start(response(), db, 'cross-site'), { status: 403 });
  assert.throws(() => auth.start(response(), db), { status: 403 });
  assert.equal(db.calls.length, 0);

  const res = response();
  await auth.start(res, db, 'same-origin');
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.get('location'), '/admin');
  assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const user = auth.authenticate({ headers: { cookie } });
  assert.equal(user.admin, 'local:google-test');
  assert.equal(auth.display(user), 'Local Test Admin');
  assert.ok(db.calls.some((call) => call.values.includes('Local test login')));
  auth.logout({ headers: { cookie } }, response());
  assert.throws(() => auth.authenticate({ headers: { cookie } }), { status: 401 });
});

test('Google OAuth creates an admin session only for an allowed verified email', async () => {
  const requests = [];
  const auth = googleAdminAuth({
    clientId: 'client-id',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:5174/api/auth/google/callback',
    allowedEmails: 'admin@example.com',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return url.includes('/token')
        ? Response.json({ access_token: 'access-token' })
        : Response.json({ sub: 'google-subject', email: 'Admin@Example.com', email_verified: true });
    },
  });
  const { state, location } = begin(auth);
  assert.equal(location.searchParams.get('scope'), 'openid email profile');
  assert.equal(location.searchParams.has('client_secret'), false);

  const res = response();
  const db = database();
  await auth.callback(new URLSearchParams({ state, code: 'authorization-code' }), res, db);
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.get('location'), '/admin');
  assert.match(res.headers.get('set-cookie'), /^moveon_google_admin=/);
  assert.equal(requests[0].options.body.get('client_secret'), 'client-secret');
  assert.ok(db.calls.some((call) => call.sql.includes('INSERT INTO moveon.staff')));

  const cookie = res.headers.get('set-cookie').split(';')[0];
  const user = auth.authenticate({ headers: { cookie } });
  assert.equal(user.admin, 'google:google-subject');
  assert.equal(auth.display(user), 'admin@example.com');
});

test('Google OAuth rejects unlisted accounts and consumes state once', async () => {
  const auth = googleAdminAuth({
    clientId: 'client-id',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:5174/api/auth/google/callback',
    allowedEmails: 'admin@example.com',
    fetchImpl: async (url) =>
      url.includes('/token')
        ? Response.json({ access_token: 'access-token' })
        : Response.json({ sub: 'other-subject', email: 'other@example.com', email_verified: true }),
  });
  const { state } = begin(auth);
  const db = database();
  const denied = response();
  await auth.callback(new URLSearchParams({ state, code: 'authorization-code' }), denied, db);
  assert.match(denied.headers.get('location'), /not%20authorized/);
  assert.equal(denied.headers.has('set-cookie'), false);

  const replay = response();
  await auth.callback(new URLSearchParams({ state, code: 'authorization-code' }), replay, db);
  assert.match(replay.headers.get('location'), /expired/);
});
