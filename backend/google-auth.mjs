import { randomBytes } from 'node:crypto';
import { ensure, RequestError } from './errors.mjs';
import { requireLocal } from './local-only.mjs';

import { googleAuthorizationUrl, googleIdentity } from './google-identity.mjs';

export function googleAdminAuth({
  clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || '',
  clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || '',
  redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI || '',
  allowedEmails = process.env.GOOGLE_ADMIN_EMAILS || '',
  testSignIn = false,
  now = Date.now,
  fetchImpl = fetch,
} = {}) {
  requireLocal();
  const allowed = new Set(
    allowedEmails
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
  const configured = testSignIn || Boolean(clientId && clientSecret && redirectUri && allowed.size);
  const sessions = new Map();
  const states = new Map();
  const cookie = 'moveon_google_admin';
  const secure = !testSignIn && redirectUri.startsWith('https://');
  const sessionToken = (req) =>
    req.headers.cookie
      ?.split('; ')
      .find((value) => value.startsWith(cookie + '='))
      ?.slice(cookie.length + 1);
  const issue = (res, value, age) =>
    res.setHeader(
      'Set-Cookie',
      cookie +
        '=' +
        value +
        '; Path=/api/admin; HttpOnly; SameSite=' + (testSignIn ? 'Strict' : 'Lax') + '; Max-Age=' +
        age +
        (secure ? '; Secure' : ''),
    );
  const redirect = (res, location) => {
    res.statusCode = 302;
    res.setHeader('Location', location);
    return Buffer.alloc(0);
  };

  async function openSession(res, db, admin, email, action) {
    await db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(7061)');
      await tx.query(
        `INSERT INTO moveon.staff(id,super,active) VALUES($1,true,true)
         ON CONFLICT(id) DO UPDATE SET super=true,active=true`,
        [admin],
      );
      await tx.query(
        "INSERT INTO moveon.activity(admin,section,record,action,reason) VALUES($1,'staff',$1,$2,$3)",
        [admin, action, email],
      );
    });
    const id = randomBytes(32).toString('hex');
    sessions.set(id, { admin, email, expires: now() + 8 * 3_600_000, links: new Map() });
    issue(res, id, 28_800);
    return redirect(res, '/admin');
  }

  return {
    provider: 'google',
    configured,
    start(res, db, fetchSite) {
      if (testSignIn) {
        ensure(fetchSite === 'same-origin', 403, 'Open the local admin sign-in page first.');
        return openSession(res, db, 'local:google-test', 'Local Test Admin', 'Local test login');
      }
      ensure(configured, 503, 'Google sign-in is not configured.');
      const timestamp = now();
      for (const [key, expires] of states) if (expires <= timestamp) states.delete(key);
      const state = randomBytes(32).toString('hex');
      states.set(state, timestamp + 10 * 60_000);
      return redirect(res, googleAuthorizationUrl({ clientId, redirectUri, state, scope: 'openid email profile' }));
    },
    async callback(params, res, db) {
      try {
        ensure(configured && !testSignIn, 503, 'Google sign-in is not configured.');
        ensure(!params.get('error'), 401, 'Google sign-in was cancelled.');
        const state = params.get('state') || '';
        const expires = states.get(state);
        states.delete(state);
        ensure(expires && expires > now(), 401, 'Google sign-in expired. Please try again.');
        const profile = await googleIdentity({ clientId, clientSecret, redirectUri, code: params.get('code'), fetchImpl });
        const { email } = profile;
        ensure(allowed.has(email), 403, 'This Google account is not authorized for Moveon Admin.');

        return await openSession(res, db, 'google:' + profile.sub, email, 'Google login');
      } catch (error) {
        const message =
          error instanceof RequestError ? error.message : 'Google sign-in failed. Please retry.';
        if (!(error instanceof RequestError)) console.error('Google admin sign-in failed', error.name);
        return redirect(res, '/admin?auth_error=' + encodeURIComponent(message));
      }
    },
    authenticate(req) {
      const user = sessions.get(sessionToken(req));
      ensure(user && user.expires > now(), 401, 'Sign in to access listing requests.');
      return user;
    },
    display(user) {
      return user.email;
    },
    logout(req, res) {
      sessions.delete(sessionToken(req));
      issue(res, '', 0);
      return {};
    },
    grant(user, id) {
      const key = randomBytes(32).toString('hex');
      user.links.set(key, { id, expires: now() + 300_000 });
      return key;
    },
    resolve(user, key) {
      const link = user.links.get(key);
      ensure(link && link.expires > now(), 403, 'Document link expired or invalid.');
      return link.id;
    },
  };
}
