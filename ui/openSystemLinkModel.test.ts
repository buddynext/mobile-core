/** openSystemLink: which links go to the OS, the iOS geo: rewrite, and the toast on failure. */
import { runOpenSystemLink, systemLinkUrl } from './openSystemLinkModel';

describe('systemLinkUrl', () => {
  it('accepts mail, phone, sms, otpauth and map links', () => {
    for (const url of ['mailto:a@b.test', 'tel:+15551234', 'sms:+15551234', 'otpauth://totp/x?secret=ABC', 'geo:1.5,2.5', 'maps:?q=cafe']) {
      expect(systemLinkUrl(url, 'android')).toBe(url);
    }
    expect(systemLinkUrl('https://maps.apple.com/?q=cafe', 'ios')).toBe('https://maps.apple.com/?q=cafe');
    expect(systemLinkUrl('https://www.google.com/maps/place/x', 'android')).toBe('https://www.google.com/maps/place/x');
  });

  it('refuses web pages, scripts and look-alike hosts', () => {
    for (const url of ['https://example.com', 'javascript:alert(1)', 'file:///etc/passwd', 'https://maps.apple.com.evil.test/', 'https://user@maps.apple.com/', 'http://maps.apple.com/', 'https://www.google.com/search', 'tel:1 2']) {
      expect(systemLinkUrl(url, 'ios')).toBeNull();
    }
  });

  it('turns geo: into Apple Maps on iOS', () => {
    expect(systemLinkUrl('geo:1.5,2.5?q=Cafe%20Uno', 'ios')).toBe('https://maps.apple.com/?ll=1.5%2C2.5&q=Cafe+Uno');
    expect(systemLinkUrl('geo:0,0?q=Paris', 'ios')).toBe('https://maps.apple.com/?q=Paris');
  });
});

describe('runOpenSystemLink', () => {
  const deps = (canOpen: boolean | Error, openFails = false) => {
    const notify = jest.fn();
    const open = jest.fn(() => (openFails ? Promise.reject(new Error('no')) : Promise.resolve()));
    return {
      notify,
      open,
      d: {
        os: 'ios',
        canOpen: () => (canOpen instanceof Error ? Promise.reject(canOpen) : Promise.resolve(canOpen)),
        open,
        notify,
        strings: { linkCannotOpen: 'No app' },
      },
    };
  };

  it('opens when the OS can take it', async () => {
    const { d, open, notify } = deps(true);
    await expect(runOpenSystemLink('tel:+1555', d)).resolves.toBe(true);
    expect(open).toHaveBeenCalledWith('tel:+1555');
    expect(notify).not.toHaveBeenCalled();
  });

  it('toasts and resolves false when nothing can open it, it throws, or it is not a system link', async () => {
    for (const [url, can, fails] of [['mailto:a@b.test', false, false], ['tel:1', new Error('x'), false], ['sms:1', true, true], ['https://example.com', true, false]] as const) {
      const { d, notify } = deps(can, fails);
      await expect(runOpenSystemLink(url, d)).resolves.toBe(false);
      expect(notify).toHaveBeenCalledWith('No app');
    }
  });
});
