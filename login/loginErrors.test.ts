/** Sign-in errors: under the field they belong to, and a bad address reads as an address problem. */
import fs from 'fs';
import path from 'path';

import { getUiStrings } from '../ui/uiStrings';
import { credentialErrors, siteErrorMessage, siteHost } from './loginModel';

const strings = getUiStrings();
const ctx = (over = {}) => ({ typed: true, offline: false, host: 'clubb.example', product: 'BuddyNext', ...over });

describe('credentialErrors', () => {
  it('puts each missing value under its own field', () => {
    expect(credentialErrors('', '', strings)).toEqual({ user: 'Enter your email or username.', password: 'Enter your password.' });
    expect(credentialErrors('ana', '', strings)).toEqual({ user: undefined, password: 'Enter your password.' });
    expect(credentialErrors('  ', 'pw', strings).user).toBeDefined();
    expect(credentialErrors('ana', 'pw', strings)).toEqual({ user: undefined, password: undefined });
  });
});

describe('siteErrorMessage', () => {
  const notFound = "We couldn't find a community at clubb.example. Check the address.";

  const unreachable = "We couldn't reach clubb.example. Check the address and your connection, then try again.";

  it('a typed site that answered but is not a community says so', () => {
    expect(siteErrorMessage({ kind: 'wrong-site' }, ctx(), strings)).toBe(notFound);
  });

  it('a typed site that never answered (DNS, timeout, 5xx) says it could not be reached, not that it is not a community', () => {
    expect(siteErrorMessage({ kind: 'unreachable' }, ctx(), strings)).toBe(unreachable);
    expect(siteErrorMessage({ kind: 'unreachable', serverError: true }, ctx(), strings)).toBe(unreachable);
  });

  it('stays a connection message when the device is offline', () => {
    expect(siteErrorMessage({ kind: 'unreachable' }, ctx({ offline: true }), strings)).toBe(strings.gateOfflineMessage);
  });

  it('a saved or locked site that stops answering is never blamed on its address', () => {
    expect(siteErrorMessage({ kind: 'unreachable' }, ctx({ typed: false }), strings)).toBe(strings.gateOfflineMessage);
    expect(siteErrorMessage({ kind: 'wrong-site' }, ctx({ typed: false }), strings)).toContain('not set up for the BuddyNext app');
  });

  it('an app that is off keeps the site reason', () => {
    expect(siteErrorMessage({ kind: 'app-off', message: 'Closed for maintenance.' }, ctx(), strings)).toBe('Closed for maintenance.');
  });

  it('siteHost drops the scheme and trailing slash', () => {
    expect(siteHost('https://club.example.com/')).toBe('club.example.com');
  });
});

describe('LoginScreen source', () => {
  const src = fs.readFileSync(path.join(__dirname, 'LoginScreen.tsx'), 'utf8');

  it('gives every link a 44pt target, never a hitSlop on a short text', () => {
    expect(src).not.toMatch(/hitSlop/);
    expect(src).toMatch(/linkTarget: \{ minHeight: 44, minWidth: 44/);
    expect(src.match(/style=\{styles\.linkTarget\}/g)).toHaveLength(3); // forgot, create, legal links
  });

  it('draws field errors under the fields and focuses the first bad one', () => {
    expect(src).toMatch(/error=\{fieldErrors\.user\}/);
    expect(src).toMatch(/error=\{fieldErrors\.password\}/);
    expect(src).toMatch(/\(missing\.user \? userInput : passwordInput\)\.current\?\.focus\(\)/);
    expect(src).toMatch(/error=\{siteError \?\? undefined\}/);
  });

  it('shows the terms reason right under the disabled Sign in button', () => {
    expect(src).toMatch(/disabled=\{held\} onPress=\{\(\) => void signInWithPassword\(\)\} \/>\n\s*\{held \? <HeldReason/);
  });
});

describe('LoginScreen as Switch community', () => {
  const src = fs.readFileSync(path.join(__dirname, 'LoginScreen.tsx'), 'utf8');
  it('draws a labelled close only when onClose is given, and checks the current site', () => {
    expect(src).toMatch(/\{onClose \? \(\n\s*<Pressable\n\s*onPress=\{onClose\}\n\s*accessibilityRole="button"\n\s*accessibilityLabel=\{strings\.close\}/);
    expect(src).toMatch(/currentSiteUrl=\{currentSiteUrl \?\? activeSiteUrl\}/);
  });
});

it('as Switch community it starts on the saved sites, not the current site doors', () => {
  const src = fs.readFileSync(path.join(__dirname, 'LoginScreen.tsx'), 'utf8');
  expect(src).toMatch(/const startUrl = lockedSiteUrl \?\? \(onClose \? null : activeSiteUrl\);/);
});
