import { FALLBACK_AUTH_CONFIG, type AuthConfig } from '../auth/authConfig';
import { getUiStrings } from '../ui/uiStrings';
import {
  isSecureForPassword,
  passwordErrorKind,
  passwordErrorMessage,
  providerLabel,
  selectDoors,
  signInHeld,
  siteUrlFromInput,
} from './loginModel';

const S = 'https://site.com';

const auth = (over: Partial<AuthConfig>): AuthConfig => ({ ...FALLBACK_AUTH_CONFIG, password: true, ...over });
const google = { id: 'google', label: 'Google' };
const apple = { id: 'apple', label: 'Apple' };

describe('selectDoors', () => {
  it('always offers the website door', () => {
    expect(selectDoors(FALLBACK_AUTH_CONFIG, 'ios', S)).toEqual({ password: false, providers: [], website: true, passwordInsecure: false });
  });

  it('hides the password form when the site turns it off', () => {
    expect(selectDoors(auth({ password: false }), 'android', S).password).toBe(false);
    expect(selectDoors(auth({}), 'android', S).password).toBe(true);
  });

  it('on iOS drops social buttons when Apple is missing', () => {
    expect(selectDoors(auth({ providers: [google] }), 'ios', S).providers).toEqual([]);
    expect(selectDoors(auth({ providers: [google] }), 'android', S).providers).toEqual([google]);
  });

  it('on iOS keeps every provider, Apple first, when Apple is there', () => {
    expect(selectDoors(auth({ providers: [google, apple] }), 'ios', S).providers).toEqual([apple, google]);
  });
});

describe('providerLabel', () => {
  const strings = getUiStrings();
  it('uses Apple’s exact wording', () => {
    expect(providerLabel(apple, strings)).toBe('Sign in with Apple');
    expect(providerLabel(google, strings)).toBe('Continue with Google');
  });
});

describe('password errors', () => {
  const strings = getUiStrings();

  it('explains an app password typed as the password', () => {
    expect(passwordErrorKind('wpss_token_cannot_mint', 401)).toBe('token-cannot-mint');
    expect(passwordErrorMessage('jetonomy_token_cannot_mint', 401, 'raw', strings)).toBe(strings.loginTokenCannotMint);
  });

  it('sends a two-factor account to the website door', () => {
    expect(passwordErrorKind('twofa_required', 200)).toBe('twofa');
    expect(passwordErrorKind('wpss_2fa_required', 401)).toBe('twofa');
  });

  it('keeps the site message for a wrong password or a refusal only the site can explain', () => {
    expect(passwordErrorMessage('rest_login_failed', 401, 'Nope.', strings)).toBe('Nope.');
    expect(passwordErrorMessage('invalid_credentials', 401, null, strings)).toBe(strings.loginWrong);
    expect(passwordErrorMessage('bn_login_ip', 403, 'Blocked network.', strings)).toBe('Blocked network.');
  });

  it('sorts the rest', () => {
    expect(passwordErrorKind('rest_missing_credentials', 400)).toBe('missing');
    expect(passwordErrorKind('app_passwords_unavailable', 200)).toBe('unavailable');
    expect(passwordErrorKind('rest_no_route', 404)).toBe('unavailable');
    expect(passwordErrorKind('bn_rate_limited', 429)).toBe('rate-limited');
    expect(passwordErrorKind('network', null)).toBe('network');
  });
});

describe('siteUrlFromInput', () => {
  it('takes the last URL when a paste was appended to a prefilled one', () => {
    expect(siteUrlFromInput('http://buddynext.localhttps://example.com/')).toBe('https://example.com');
    expect(siteUrlFromInput('https://old.comhttp://buddynext.local')).toBe('http://buddynext.local');
  });

  it('adds https to a bare host and keeps a subdirectory', () => {
    expect(siteUrlFromInput('  Example.com/community/ ')).toBe('https://example.com/community');
  });

  it('refuses text that is not a site', () => {
    expect(siteUrlFromInput('')).toBeNull();
    expect(siteUrlFromInput('hello')).toBeNull();
  });
});

describe('the password door needs https (1.7.0)', () => {
  const on: AuthConfig = { ...FALLBACK_AUTH_CONFIG, password: true };

  it('hides the password door on a plain-http public site and says why', () => {
    const doors = selectDoors(on, 'android', 'http://site.com');
    expect(doors).toMatchObject({ password: false, passwordInsecure: true, website: true });
    expect(passwordErrorMessage('insecure_site', null, null, getUiStrings())).toBe(getUiStrings().loginInsecureSite);
  });

  it('hides the website door on web, where its native return link cannot arrive', () => {
    const auth: AuthConfig = { ...on, providers: [{ id: 'google', label: 'Google' }] };
    const web = selectDoors(auth, 'web', 'https://site.com');
    expect([web.password, web.website, web.providers.length]).toEqual([true, false, 0]);
    // With no working password door, keep the website door rather than show no way in.
    expect(selectDoors({ ...auth, password: false }, 'web', 'https://site.com').website).toBe(true);
    expect(selectDoors(auth, 'android', 'https://site.com').website).toBe(true);
  });

  it('production builds: https and loopback only', () => {
    expect(selectDoors(on, 'android', 'https://site.com').password).toBe(true);
    for (const url of ['http://localhost:8080', 'http://127.0.0.1', 'http://[::1]:8080']) {
      expect(isSecureForPassword(url)).toBe(true);
    }
    for (const url of ['http://buddynext.local', 'http://site.com', 'http://localhost.evil.com', 'ftp://site.com']) {
      expect(isSecureForPassword(url)).toBe(false);
    }
    expect(selectDoors(on, 'ios', 'http://buddynext.local').passwordInsecure).toBe(true);
  });

  it('development builds also allow *.local over http', () => {
    expect(isSecureForPassword('http://buddynext.local', true)).toBe(true);
    expect(selectDoors(on, 'ios', 'http://buddynext.local', true).password).toBe(true);
  });
});

describe('accountLinks (1.8.0)', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { accountLinks } = require('./loginModel') as typeof import('./loginModel');
  const SITE = 'https://site.example/community';
  const shown = { password: true };

  it('shows Create account only when registration is open, and Forgot password with the password door', () => {
    expect(accountLinks(SITE, { register: true }, shown)).toEqual({
      register: 'https://site.example/community/wp-login.php?action=register',
      lostPassword: 'https://site.example/community/wp-login.php?action=lostpassword',
    });
    expect(accountLinks(SITE, { register: false }, shown)).toEqual({
      register: null,
      lostPassword: 'https://site.example/community/wp-login.php?action=lostpassword',
    });
    expect(accountLinks(SITE, { register: false }, { password: false })).toEqual({ register: null, lostPassword: null });
    expect(accountLinks(SITE, { register: true }, { password: false }).register).not.toBeNull();
  });

  it('uses the site’s own URLs when sent, never another site’s', () => {
    const links = accountLinks(
      SITE,
      { register: true, registerUrl: 'https://site.example/community/join/', lostPasswordUrl: 'https://evil.example/reset' },
      shown
    );
    expect(links.register).toBe('https://site.example/community/join/');
    expect(links.lostPassword).toBe('https://site.example/community/wp-login.php?action=lostpassword');
    expect(accountLinks(SITE, { register: true, registerUrl: 'javascript:alert(1)' }, shown).register).toBe(
      'https://site.example/community/wp-login.php?action=register'
    );
    expect(accountLinks(SITE, { register: true, registerUrl: 'https://site.example/other/' }, shown).register).toBe(
      'https://site.example/community/wp-login.php?action=register'
    );
  });

  it('reads the URLs from the auth block', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { sanitizeAuthBlock } = require('../auth/authConfig') as typeof import('../auth/authConfig');
    const auth = sanitizeAuthBlock({ auth: { register: true, register_url: 'https://s/x', lostpassword_url: 7 } });
    expect([auth.register, auth.registerUrl, auth.lostPasswordUrl]).toEqual([true, 'https://s/x', undefined]);
  });

  it('falls back to the shared links block for the site pages', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { sanitizeAuthBlock } = require('../auth/authConfig') as typeof import('../auth/authConfig');
    const links = { register: 'https://s/join', lost_password: 'https://s/login/reset/' };
    const auth = sanitizeAuthBlock({ auth: { register: true }, links });
    expect([auth.registerUrl, auth.lostPasswordUrl]).toEqual(['https://s/join', 'https://s/login/reset/']);
    expect(sanitizeAuthBlock({ auth: { lostpassword_url: 'https://s/own' }, links }).lostPasswordUrl).toBe('https://s/own');
  });
});

import { platformLabel } from './loginModel';

describe('platformLabel', () => {
  test.each([['ios', 'iOS'], ['android', 'Android'], ['web', 'Web']])('%s -> %s', (os, label) => {
    expect(platformLabel(os)).toBe(label);
  });
});

describe('signInHeld', () => {
  it('holds only on an explicit false', () => {
    expect(signInHeld(false)).toBe(true);
    expect(signInHeld(true)).toBe(false);
    expect(signInHeld(undefined)).toBe(false);
  });
});
