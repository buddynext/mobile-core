/** The built-in terms step (1.11.1): Apple guideline 1.2, asked before sign-in. */

import { createMemoryStorage } from '../storage/keyValueStorage';
import { getUiStrings } from '../ui/uiStrings';
import { legalLinks, readTermsAccepted, rememberTermsAccepted, signInHeld, termsAcceptanceKey, termsGate, termsStep } from './loginModel';

const S = 'https://site.com';
const strings = getUiStrings();

describe('legalLinks', () => {
  it('fills a page the site did not set from the fallback, and never overrides one it did', () => {
    const fallback = { privacy: 'https://publisher.example/privacy/', guidelines: 'not a url' };
    expect(legalLinks({ privacy_url: '', terms_url: '' }, fallback)).toEqual({
      terms: null,
      privacy: 'https://publisher.example/privacy/',
      guidelines: null,
    });
    expect(legalLinks({ privacy_url: 'https://site.example/p' }, fallback).privacy).toBe('https://site.example/p');
    expect(legalLinks(undefined, { privacy: 'javascript:alert(1)' }).privacy).toBeNull();
  });

  it('reads the BuddyNext shape', () => {
    expect(
      legalLinks({
        privacy_url: 'https://site.com/privacy',
        terms_url: '',
        eula_url: 'https://site.com/eula',
        guidelines_url: 'https://site.com/rules',
        abuse_contact: 'abuse@site.com',
      })
    ).toEqual({ terms: 'https://site.com/eula', privacy: 'https://site.com/privacy', guidelines: 'https://site.com/rules' });
  });

  it('reads the MediaVerse shape', () => {
    expect(
      legalLinks({
        eula_url: null,
        terms_url: 'https://mv.com/terms',
        privacy_policy_url: 'https://mv.com/privacy',
        community_guidelines_url: 'https://mv.com/guidelines',
      })
    ).toEqual({ terms: 'https://mv.com/terms', privacy: 'https://mv.com/privacy', guidelines: 'https://mv.com/guidelines' });
  });

  it('drops a non-http URL and falls through to the next key', () => {
    expect(legalLinks({ eula_url: 'javascript:alert(1)', terms_url: 'ftp://x.com/t', privacy_url: 'mailto:a@b.c' })).toEqual({
      terms: null,
      privacy: null,
      guidelines: null,
    });
    expect(legalLinks({ eula_url: 'javascript:alert(1)', terms_url: 'https://x.com/t' }).terms).toBe('https://x.com/t');
  });

  it('reads a missing or malformed block as no links', () => {
    for (const legal of [undefined, null, 'x', 3]) {
      expect(legalLinks(legal)).toEqual({ terms: null, privacy: null, guidelines: null });
    }
  });
});

describe('termsGate', () => {
  const noApp = { hasTermsSlot: false };

  it('holds sign-in until accepted when the site sets terms, then releases it', () => {
    const held = termsGate({ terms: 'https://site.com/t' }, noApp, false);
    expect(held).toEqual({ builtIn: true, linksOnly: false, termsAccepted: false });
    expect(signInHeld(held.termsAccepted)).toBe(true);
    expect(signInHeld(termsGate({ terms: 'https://site.com/t' }, noApp, true).termsAccepted)).toBe(false);
  });

  it('holds nothing when the site sets no terms, and still shows its privacy and guidelines links', () => {
    const gate = termsGate({ terms: null }, noApp, false);
    expect(gate).toEqual({ builtIn: false, linksOnly: true, termsAccepted: undefined });
    expect(signInHeld(gate.termsAccepted)).toBe(false);
    const links = termsStep({ terms: null, privacy: 'https://site.com/p', guidelines: 'https://site.com/g' }, strings).links;
    expect(links.map((l) => l.key)).toEqual(['privacy', 'guidelines']);
  });

  it('lets an app that passes termsAccepted or termsSlot own the step', () => {
    const terms = { terms: 'https://site.com/t' };
    expect(termsGate(terms, { termsAccepted: true, hasTermsSlot: false }, false)).toEqual({ builtIn: false, linksOnly: false, termsAccepted: true });
    expect(termsGate(terms, { termsAccepted: false, hasTermsSlot: true }, true)).toEqual({ builtIn: false, linksOnly: false, termsAccepted: false });
    expect(termsGate(terms, { hasTermsSlot: true }, false)).toEqual({ builtIn: false, linksOnly: false, termsAccepted: undefined });
  });
});

describe('termsStep', () => {
  it('always carries the conduct line, with the guidelines link only when set', () => {
    const without = termsStep({ terms: 'https://site.com/t', privacy: null, guidelines: null }, strings);
    expect(without.conduct).toBe('This community has no tolerance for objectionable content or abusive behaviour.');
    expect(without.agree).toBe('I agree to the Terms of Use');
    expect(without.links.map((l) => l.key)).toEqual(['terms']);

    const all = termsStep({ terms: 'https://site.com/t', privacy: 'https://site.com/p', guidelines: 'https://site.com/g' }, strings);
    expect(all.conduct).toBe(strings.loginTermsConduct);
    expect(all.links).toEqual([
      { key: 'terms', label: 'Terms of Use', url: 'https://site.com/t' },
      { key: 'privacy', label: 'Privacy Policy', url: 'https://site.com/p' },
      { key: 'guidelines', label: 'Community guidelines', url: 'https://site.com/g' },
    ]);
  });
});

describe('remembered acceptance', () => {
  it('is remembered per site and terms URL, and asked again when the URL changes', async () => {
    const storage = createMemoryStorage();
    expect(await readTermsAccepted(storage, S, 'https://site.com/t1')).toBe(false);
    await rememberTermsAccepted(storage, S, 'https://site.com/t1');
    expect(await readTermsAccepted(storage, `${S}/`, 'https://site.com/t1')).toBe(true);
    expect(await readTermsAccepted(storage, S, 'https://site.com/t2')).toBe(false);
    expect(await readTermsAccepted(storage, 'https://other.com', 'https://site.com/t1')).toBe(false);
  });

  it('is forgotten when the member unticks', async () => {
    const storage = createMemoryStorage();
    await rememberTermsAccepted(storage, S, 'https://site.com/t1');
    await rememberTermsAccepted(storage, S, null);
    expect(storage.snapshot()[termsAcceptanceKey(S)]).toBeUndefined();
  });

  it('reads a failing storage as not accepted', async () => {
    const broken = { getItem: async () => Promise.reject(new Error('x')), setItem: async () => undefined, removeItem: async () => undefined };
    expect(await readTermsAccepted(broken, S, 'https://site.com/t1')).toBe(false);
  });
});

import { loginContentPadding } from './loginModel';

describe('loginContentPadding', () => {
  it('keeps the old 48 on small insets', () => {
    expect(loginContentPadding({ top: 0, bottom: 0 })).toEqual({ paddingTop: 48, paddingBottom: 48 });
  });
  it('clears a tall status bar', () => {
    expect(loginContentPadding({ top: 59, bottom: 34 })).toEqual({ paddingTop: 83, paddingBottom: 58 });
  });
});
