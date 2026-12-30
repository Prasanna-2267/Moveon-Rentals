import { requireLocal } from './local-only.mjs';
import { ensure, RequestError } from './errors.mjs';

async function siteverify(request, secret, token) {
  try {
    const response = await request('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({ secret, response: token }),
    });
    if (!response.ok) throw new Error();
    return await response.json();
  } catch {
    throw new RequestError(503, 'Turnstile is unavailable. Please retry.');
  }
}

export function turnstileVerifier({ secret = process.env.TURNSTILE_SECRET_KEY, hostname = process.env.TURNSTILE_HOSTNAME, request = fetch } = {}) {
  return async (token, action) => {
    ensure(secret && hostname, 503, 'Turnstile is unavailable. Please retry.');
    ensure(typeof token === 'string' && token.length > 0 && token.length <= 2048, 403, 'Complete verification again.');
    const result = await siteverify(request, secret, token);
    ensure(result?.success === true && result.hostname === hostname && result.action === action,
      403, 'Verification failed. Please retry.');
  };
}

// Public dummy credential from Cloudflare's Turnstile testing documentation.
// Never use the dummy challenge timestamp or hostname as real attestations.
export function testTurnstile(request = fetch) {
  requireLocal();
  return async (token) => {
    // The always-pass test credential may even accept arbitrary strings.
    ensure(token === 'XXXX.DUMMY.TOKEN.XXXX', 403, 'Complete verification again.');
    const result = await siteverify(request, '1x0000000000000000000000000000000AA', token);
    ensure(
      result?.success === true && result.hostname === 'example.com',
      403,
      'Verification failed. Please retry.',
    );
  };
}
