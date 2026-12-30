import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { ensure, RequestError } from './errors.mjs';
import { googleAuthorizationUrl, googleIdentity } from './google-identity.mjs';

const sessionName = 'moveon_partner';
const stateName = 'moveon_partner_state';
const denied = 'Sign in with the Google email used to submit your listing, or contact Moveon for access.';
const oauthPath = '/api/partner/auth/google';
const token = () => randomBytes(32).toString('hex');
const testOwner = { id: '2044c62d-152b-49e3-9d2c-33e99612d132', email: 'owner@moveon.test' };

function cookie(req, name) {
  return req.headers.cookie?.split(';').map((entry) => entry.trim()).find((entry) => entry.startsWith(name + '='))?.slice(name.length + 1);
}

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  return Buffer.alloc(0);
}

export function partnerAuth({
  clientId = process.env.GOOGLE_OAUTH_CLIENT_ID,
  clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET,
  redirectUri = process.env.GOOGLE_PARTNER_REDIRECT_URI,
  fetchImpl = fetch,
  now = Date.now,
  testPassword,
} = {}) {
  const configured = Boolean(clientId && clientSecret && redirectUri);
  const secure = redirectUri?.startsWith('https://');
  const testConfigured = typeof testPassword === 'string' && testPassword.length >= 12;
  const states = new Map();
  const sessions = new Map();
  const setCookie = (res, name, value, path, age) => res.appendHeader('Set-Cookie',
    name + '=' + value + '; Path=' + path + '; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : ''));
  const sweep = (map) => {
    for (const [key, entry] of map) if (entry.expires <= now()) map.delete(key);
  };
  const createSession = (req, res, ownerId, email) => {
    sweep(sessions);
    sessions.delete(cookie(req, sessionName));
    const session = token();
    sessions.set(session, { ownerId, email, expires: now() + 28_800_000 });
    setCookie(res, sessionName, session, '/api/partner', 28_800);
  };

  return {
    configured,
    testConfigured,
    async testLogin(req, res, db, { email, password }) {
      ensure(testConfigured, 404, 'Test sign-in is unavailable.');
      const digest = (value) => createHash('sha256').update(value).digest();
      ensure(typeof email === 'string' && email.trim().toLowerCase() === testOwner.email &&
        typeof password === 'string' && timingSafeEqual(digest(password), digest(testPassword)),
      401, 'Check the test owner email and password.');
      await db.query(`INSERT INTO moveon.owners
        (id,full_name,owner_type,mobile,whatsapp,email,contact_preference,address,city,state,pin,verification)
        VALUES($1,'Moveon Test Food Truck Owner','individual','+919000000002','+919000000002',
          $2,'email','Test address','Chennai','Tamil Nadu','600001','verified')
        ON CONFLICT(id) DO NOTHING`, [testOwner.id, testOwner.email]);
      const { rows: [owner] } = await db.query(`SELECT id FROM moveon.owners
        WHERE id=$1 AND email=$2 AND verification='verified' AND account='active' AND linked_to IS NULL`, [testOwner.id, testOwner.email]);
      ensure(owner, 403, 'The test owner account is inactive.');
      createSession(req, res, owner.id, testOwner.email);
      return {};
    },
    start(req, res) {
      ensure(configured, 503, 'Partner sign-in is unavailable. Contact Moveon.');
      ensure(!['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']), 403, 'Open the partner sign-in page first.');
      sweep(states);
      states.delete(cookie(req, stateName));
      const state = token();
      const verifier = token();
      states.set(state, { verifier, expires: now() + 600_000 });
      setCookie(res, stateName, state, oauthPath, 600);
      return redirect(res, googleAuthorizationUrl({
        clientId, redirectUri, state, challenge: createHash('sha256').update(verifier).digest('base64url'),
      }));
    },
    async callback(req, res, db, params) {
      try {
        const state = params.get('state');
        const current = states.get(state);
        ensure(configured && state && state === cookie(req, stateName) && current && current.expires > now(),
          401, 'Sign-in expired. Please start again.');
        states.delete(state);
        setCookie(res, stateName, '', oauthPath, 0);
        ensure(!params.get('error'), 401, 'Google sign-in was cancelled.');
        const profile = await googleIdentity({
          clientId, clientSecret, redirectUri, code: params.get('code'), verifier: current.verifier, fetchImpl,
        });
        // Google is authoritative for Gmail and accounts managed by Google Workspace.
        ensure(profile.email.endsWith('@gmail.com') || (typeof profile.hd === 'string' && profile.hd), 403, denied);
        const { rows: [owner] } = await db.query(`SELECT o.id FROM moveon.owners o
          WHERE lower(o.email)=$1 AND o.account='active' AND o.linked_to IS NULL
          AND (o.verification='verified' OR EXISTS (
            SELECT 1 FROM moveon.listings l WHERE l.owner_id=o.id OR l.respondent_id=o.id
          ))
          ORDER BY (o.verification='verified') DESC,o.created_at DESC,o.id LIMIT 1`, [profile.email]);
        ensure(owner, 403, denied);
        createSession(req, res, owner.id, profile.email);
        return redirect(res, '/partner');
      } catch (error) {
        if (!(error instanceof RequestError)) console.error('Partner sign-in failed', error.code ?? error.name);
        const message = error instanceof RequestError ? error.message : 'Google sign-in could not be completed. Please retry.';
        return redirect(res, '/partner?auth_error=' + encodeURIComponent(message));
      }
    },
    async owner(req, db) {
      const session = sessions.get(cookie(req, sessionName));
      ensure(session && session.expires > now(), 401, 'Sign in to your partner account.');
      const { rows: [owner] } = await db.query(`SELECT id,reference,full_name,owner_type,business_name,business_contact,
        mobile,whatsapp,email,contact_preference,address,city,state,pin,verification
        FROM moveon.owners WHERE id=$1 AND lower(email)=$2
          AND account='active' AND linked_to IS NULL`, [session.ownerId, session.email]);
      ensure(owner, 403, denied);
      return owner;
    },
    logout(req, res) {
      sessions.delete(cookie(req, sessionName));
      setCookie(res, sessionName, '', '/api/partner', 0);
      return {};
    },
  };
}
