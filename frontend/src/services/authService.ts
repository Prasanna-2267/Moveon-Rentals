import type { DemoProfile } from './demoCheckout';

interface PendingAuthResponse {
  ok: false;
  pendingIntegration: true;
  message: string;
}

type AccountResponse = { ok: true; profile: DemoProfile } | { ok: false; message: string };
type LocalAccount = DemoProfile & { salt: number[]; verifier: string };
const accountKey = 'moveon-test-account:';
const testCustomer: DemoProfile = { name: 'Moveon Test Customer', email: 'customer@moveon.test', phone: '+919000000001' };

export function normalizeRegistrationPhone(phone: string): string | null {
  const value = phone.replace(/[\s()-]/g, '');
  const number = /^(?:\+91)?(\d{10})$/.exec(value)?.[1];
  return number ? '+91' + number : null;
}

export function verifyRegistrationPhoneOtp(code: string) {
  return import.meta.env.DEV && code === '000000';
}

async function passwordVerifier(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 }, key, 256);
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function loginWithEmail(email: string, password: string): Promise<AccountResponse> {
  if (!import.meta.env.DEV) return { ok: false, message: 'Sign-in is currently unavailable.' };
  if (email.toLowerCase() === testCustomer.email && password === 'MoveonCustomer26!') {
    return { ok: true, profile: testCustomer };
  }
  const stored = sessionStorage.getItem(accountKey + email.toLowerCase());
  const account = stored ? JSON.parse(stored) as LocalAccount : null;
  if (!account || await passwordVerifier(password, new Uint8Array(account.salt)) !== account.verifier) {
    return { ok: false, message: 'Check your email and password, or create an account.' };
  }
  const { name, phone } = account;
  return { ok: true, profile: { name, email: account.email, phone } };
}

export async function sendEmailOtp(_email: string, _purpose: 'reset'): Promise<PendingAuthResponse> {
  await delay(450);
  return {
    ok: false,
    pendingIntegration: true,
    message: 'Password-reset OTP service is not connected yet. No email was sent.',
  };
}

export async function verifyEmailOtp(_email: string, _otp: string): Promise<PendingAuthResponse> {
  await delay(350);
  return {
    ok: false,
    pendingIntegration: true,
    message:
      'Email OTP verification requires the backend API. Real verification is disabled until the OTP service is integrated.',
  };
}

export async function registerAccount(payload: {
  fullName: string;
  email: string;
  phone: string;
  otp: string;
  password: string;
}): Promise<AccountResponse> {
  if (!import.meta.env.DEV) return { ok: false, message: 'Account registration is currently unavailable.' };
  const phone = normalizeRegistrationPhone(payload.phone);
  if (!phone || !verifyRegistrationPhoneOtp(payload.otp)) return { ok: false, message: 'Verify your phone number first.' };
  const email = payload.email.toLowerCase();
  if (email === testCustomer.email) return { ok: false, message: 'This email is reserved for the test customer. Sign in to continue.' };
  const key = accountKey + email;
  if (sessionStorage.getItem(key)) return { ok: false, message: 'An account already exists for this email. Sign in to continue.' };
  const profile = { name: payload.fullName, email, phone };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const verifier = await passwordVerifier(payload.password, salt);
  sessionStorage.setItem(key, JSON.stringify({ ...profile, salt: Array.from(salt), verifier }));
  return { ok: true, profile };
}

export async function resetPassword(_payload: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<PendingAuthResponse> {
  await delay(450);
  return {
    ok: false,
    pendingIntegration: true,
    message:
      'Password reset backend is not connected yet. Your password was not changed.',
  };
}
