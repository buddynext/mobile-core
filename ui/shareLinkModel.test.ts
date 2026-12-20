import { runShareLink, shareFailureText, type ShareLinkDeps } from './shareLinkModel';

const strings = { shareFailed: 'Could not open the share sheet', shareOpeningPage: 'Opening the page instead.', unknownError: 'Unknown error' };
const make = (share: ShareLinkDeps['share']) => {
  const notify = jest.fn();
  const openPage = jest.fn().mockResolvedValue(undefined);
  return { notify, openPage, deps: { share, notify, openPage, strings } as ShareLinkDeps };
};

describe('runShareLink', () => {
  it('passes url and message separately', async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    await runShareLink('https://x.test/a', 'Look', make(share).deps);
    expect(share).toHaveBeenCalledWith({ message: 'Look', url: 'https://x.test/a' });
  });

  it('success with an undefined result does nothing', async () => {
    const m = make(jest.fn().mockResolvedValue(undefined));
    await runShareLink('https://x.test/a', 'Look', m.deps);
    expect(m.notify).not.toHaveBeenCalled();
    expect(m.openPage).not.toHaveBeenCalled();
  });

  it('AbortError returns silently', async () => {
    const m = make(jest.fn().mockRejectedValue({ name: 'AbortError', message: 'Share canceled' }));
    await runShareLink('https://x.test/a', 'Look', m.deps);
    expect(m.notify).not.toHaveBeenCalled();
    expect(m.openPage).not.toHaveBeenCalled();
  });

  it('another error toasts and opens the page', async () => {
    const m = make(jest.fn().mockRejectedValue(new Error('NotAllowedError.')));
    await runShareLink('https://x.test/a', 'Look', m.deps);
    expect(m.notify).toHaveBeenCalledWith('Could not open the share sheet: NotAllowedError. Opening the page instead.');
    expect(m.openPage).toHaveBeenCalledWith('https://x.test/a');
  });

  it('a failing browser open does not throw', async () => {
    const m = make(jest.fn().mockRejectedValue(new Error('x')));
    m.openPage.mockRejectedValue(new Error('no browser'));
    await expect(runShareLink('https://x.test/a', 'Look', m.deps)).resolves.toBeUndefined();
  });

  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'not a url', 'https://user:pw@x.test/'])('refuses %s before sharing or opening', async (bad) => {
    const share = jest.fn().mockResolvedValue(undefined);
    const m = make(share);
    await runShareLink(bad, 'Look', m.deps);
    expect(share).not.toHaveBeenCalled();
    expect(m.notify).not.toHaveBeenCalled();
    expect(m.openPage).not.toHaveBeenCalled();
  });

  it('an error without a message uses the unknown-error copy', () => {
    expect(shareFailureText(undefined, strings)).toBe('Could not open the share sheet: Unknown error. Opening the page instead.');
  });
});
