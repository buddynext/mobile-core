/**
 * "Confirm your email first" (Career Board card 10645941493): a member refused because the email
 * is not confirmed gets a way to a new link, not only the message.
 */
import axios, { type AxiosAdapter } from 'axios';
import fs from 'fs';
import path from 'path';

import { resendConfirmationLink } from '../auth/passwordLogin';
import { getUiStrings } from '../ui/uiStrings';
import { isEmailUnverified, resendAddress } from './loginModel';

function stubbed(status: number, data: unknown) {
  const seen: { url?: string; body?: unknown }[] = [];
  const adapter: AxiosAdapter = async (config) => {
    seen.push({ url: config.url, body: JSON.parse(String(config.data)) });
    return { status, data, statusText: '', headers: {}, config };
  };
  return { client: axios.create({ adapter, validateStatus: () => true }), seen };
}

const base = { siteUrl: 'https://jobs.example/', namespace: 'wcb/v1', path: '/auth/verify-email/resend', email: 'ana@jobs.example' };

describe('isEmailUnverified', () => {
  it('reads any product prefix, and nothing else', () => {
    expect(isEmailUnverified('wcb_email_unverified')).toBe(true);
    expect(isEmailUnverified('learnomy_email_unverified')).toBe(true);
    expect(isEmailUnverified('rest_login_failed')).toBe(false);
    expect(isEmailUnverified('email_unverified_later')).toBe(false);
  });
});

describe('resendAddress', () => {
  it('uses a typed email, and asks when a username was typed', () => {
    expect(resendAddress('  ana@jobs.example ')).toBe('ana@jobs.example');
    expect(resendAddress('qa_unverified')).toBeNull();
    expect(resendAddress('ana@')).toBeNull();
  });
});

describe('resendConfirmationLink', () => {
  it('posts the email to the product route and keeps the site words', async () => {
    const { client, seen } = stubbed(200, { message: 'If that address has an unconfirmed account, a new link is on its way.' });
    const result = await resendConfirmationLink({ ...base, client });
    expect(seen[0].url).toBe('https://jobs.example/wp-json/wcb/v1/auth/verify-email/resend');
    expect(seen[0].body).toEqual({ email: 'ana@jobs.example' });
    expect(result).toEqual({ ok: true, message: 'If that address has an unconfirmed account, a new link is on its way.' });
  });

  it('a refusal (rate limit) is not ok and carries the site message', async () => {
    const { client } = stubbed(429, { code: 'wcb_rate_limited', message: 'Too many requests. Please try again in an hour.' });
    expect(await resendConfirmationLink({ ...base, client })).toEqual({ ok: false, message: 'Too many requests. Please try again in an hour.' });
  });

  it('a crashed site or a network failure sends no raw text', async () => {
    const { client } = stubbed(500, { code: 'internal_server_error', message: '<p>There has been a critical error</p>' });
    expect(await resendConfirmationLink({ ...base, client })).toEqual({ ok: false, message: null });
    const down = axios.create({ adapter: async () => Promise.reject(new Error('offline')) });
    expect(await resendConfirmationLink({ ...base, client: down })).toEqual({ ok: false, message: null });
  });
});

describe('LoginScreen', () => {
  const source = fs.readFileSync(path.join(__dirname, 'LoginScreen.tsx'), 'utf8');

  it('offers the new-link button under the refusal when the product names its resend route', () => {
    expect(source).toMatch(/setUnverified\(!!product\.verifyEmailResendPath && isEmailUnverified\(result\.code\)\)/);
    expect(source).toMatch(/resendConfirmationLink\(\{[^}]*path: product\.verifyEmailResendPath/);
    expect(source).toMatch(/label=\{strings\.loginResendLink\}/);
  });

  it('has English words for the button and the after-send note', () => {
    expect(getUiStrings().loginResendLink).toBe('Send me a new link');
    expect(getUiStrings().loginResendSent).toBe('Check your email for a new link.');
  });
});
