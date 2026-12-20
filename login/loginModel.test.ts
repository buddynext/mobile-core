import { FALLBACK_AUTH_CONFIG, type AuthConfig } from '../auth/authConfig';
import { getUiStrings } from '../ui/uiStrings';
import { passwordErrorKind, passwordErrorMessage, providerLabel, selectDoors, siteUrlFromInput } from './loginModel';

const auth = (over: Partial<AuthConfig>): AuthConfig => ({ ...FALLBACK_AUTH_CONFIG, password: true, ...over });
const google = { id: 'google', label: 'Google' };
const apple = { id: 'apple', label: 'Apple' };

describe('selectDoors', () => {
  it('always offers the website door', () => {
    expect(selectDoors(FALLBACK_AUTH_CONFIG, 'ios')).toEqual({ password: false, providers: [], website: true });
  });

  it('hides the password form when the site turns it off', () => {
    expect(selectDoors(auth({ password: false }), 'android').password).toBe(false);
    expect(selectDoors(auth({}), 'android').password).toBe(true);
  });

  it('on iOS drops social buttons when Apple is missing', () => {
    expect(selectDoors(auth({ providers: [google] }), 'ios').providers).toEqual([]);
    expect(selectDoors(auth({ providers: [google] }), 'android').providers).toEqual([google]);
  });

  it('on iOS keeps every provider, Apple first, when Apple is there', () => {
    expect(selectDoors(auth({ providers: [google, apple] }), 'ios').providers).toEqual([apple, google]);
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
