import { runShareLink, shareFailureText, type ShareLinkDeps } from './shareLinkModel';

const strings = { shareFailed: 'Could not open the share sheet', shareOpeningPage: 'Opening the page instead.', shareUnavailable: "This link can't be shared.", unknownError: 'Unknown error' };
const make = (share: ShareLinkDeps['share']) => {
  const notify = jest.fn();
  const openPage = jest.fn().mockResolvedValue(undefined);
  return { notify, openPage, deps: { share, notify, openPage, strings } as ShareLinkDeps };
};

describe('runShareLink', () => {
  const url = 'https://x.test/a';

  it('passes url and message separately', async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    await runShareLink(url, 'Look', make(share).deps);
    expect(share).toHaveBeenCalledWith({ message: 'Look', url });
  });

  it('native sharedAction (with iOS activityType) is shared', async () => {
    const m = make(jest.fn().mockResolvedValue({ action: 'sharedAction', activityType: 'com.apple.UIKit.activity.Message' }));
    await expect(runShareLink(url, 'Look', m.deps)).resolves.toBe('shared');
    expect(m.notify).not.toHaveBeenCalled();
    expect(m.openPage).not.toHaveBeenCalled();
  });

  it('native dismissedAction is dismissed, silently', async () => {
    const m = make(jest.fn().mockResolvedValue({ action: 'dismissedAction' }));
    await expect(runShareLink(url, 'Look', m.deps)).resolves.toBe('dismissed');
    expect(m.notify).not.toHaveBeenCalled();
    expect(m.openPage).not.toHaveBeenCalled();
  });

  it('web success (resolves with nothing) is shared', async () => {
    const m = make(jest.fn().mockResolvedValue(undefined));
    await expect(runShareLink(url, 'Look', m.deps)).resolves.toBe('shared');
    expect(m.notify).not.toHaveBeenCalled();
    expect(m.openPage).not.toHaveBeenCalled();
  });

  it('web AbortError is dismissed, silently', async () => {
    const m = make(jest.fn().mockRejectedValue({ name: 'AbortError', message: 'Share canceled' }));
    await expect(runShareLink(url, 'Look', m.deps)).resolves.toBe('dismissed');
    expect(m.notify).not.toHaveBeenCalled();
    expect(m.openPage).not.toHaveBeenCalled();
  });

  it.each([
    ['native', new Error('Activity failed')],
    ['web', new Error('NotAllowedError.')],
  ])('%s: any other error toasts, opens the page and is failed', async (_p, err) => {
    const m = make(jest.fn().mockRejectedValue(err));
    await expect(runShareLink(url, 'Look', m.deps)).resolves.toBe('failed');
    expect(m.notify).toHaveBeenCalledWith('Could not open the share sheet. Opening the page instead.');
    expect(m.openPage).toHaveBeenCalledWith(url);
  });

  it('a failing browser open does not throw and is failed', async () => {
    const m = make(jest.fn().mockRejectedValue(new Error('x')));
    m.openPage.mockRejectedValue(new Error('no browser'));
    await expect(runShareLink(url, 'Look', m.deps)).resolves.toBe('failed');
  });

  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'not a url', 'https://user:pw@x.test/'])('refuses %s: toast, failed, nothing shared or opened', async (bad) => {
    const share = jest.fn().mockResolvedValue(undefined);
    const m = make(share);
    await expect(runShareLink(bad, 'Look', m.deps)).resolves.toBe('failed');
    expect(share).not.toHaveBeenCalled();
    expect(m.notify).toHaveBeenCalledWith("This link can't be shared.");
    expect(m.openPage).not.toHaveBeenCalled();
  });

  it('an error without a message uses the unknown-error copy', () => {
    expect(shareFailureText(strings)).toBe('Could not open the share sheet. Opening the page instead.');
  });
});
