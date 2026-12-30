import { ensure, RequestError } from './errors.mjs';

export async function postalLookup(pin, request = fetch) {
  ensure(typeof pin === 'string' && /^[1-9]\d{5}$/.test(pin), 422, 'Enter a six-digit Indian PIN code.');
  let results;
  try {
    const response = await request(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error('Postal service unavailable');
    results = await response.json();
  } catch {
    throw new RequestError(503, 'PIN lookup is temporarily unavailable.');
  }
  const offices = results?.[0]?.PostOffice;
  ensure(Array.isArray(offices) && offices.length > 0, 404, 'PIN code not found.');
  const state = offices.find((office) => typeof office?.State === 'string' && office.State.trim())?.State.trim();
  ensure(state, 404, 'No state found for this PIN.');
  return { state };
}
