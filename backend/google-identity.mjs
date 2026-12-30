import { ensure } from './errors.mjs';

export function googleAuthorizationUrl({ clientId, redirectUri, state, challenge, scope = 'openid email' }) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope, state, prompt: 'select_account',
    ...(challenge ? { code_challenge: challenge, code_challenge_method: 'S256' } : {}),
  });
  return url.toString();
}

export async function googleIdentity({ clientId, clientSecret, redirectUri, code, verifier, fetchImpl }) {
  ensure(code, 401, 'Google did not return an authorization code.');
  const tokenResponse = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri,
      grant_type: 'authorization_code', ...(verifier ? { code_verifier: verifier } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  ensure(tokenResponse.ok, 401, 'Google sign-in could not be completed.');
  const tokens = await tokenResponse.json();
  ensure(typeof tokens.access_token === 'string', 401, 'Google did not return an access token.');
  const response = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + tokens.access_token },
    signal: AbortSignal.timeout(10_000),
  });
  ensure(response.ok, 401, 'Google profile verification failed.');
  const profile = await response.json();
  const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
  ensure(typeof profile.sub === 'string' && profile.sub && profile.email_verified === true && email, 401,
    'Use a verified Google account.');
  return { ...profile, email };
}
