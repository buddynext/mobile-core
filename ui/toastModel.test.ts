import { createToastHosts, routeToast, toastBottom, toastDuration } from './toastModel';

describe('toastBottom', () => {
  it('keyboard closed: safe area plus margin', () => {
    expect(toastBottom(34, 0)).toBe(66);
  });
  it('keyboard open: keyboard height plus margin', () => {
    expect(toastBottom(34, 336)).toBe(368);
  });
  it('never drops below the safe area', () => {
    expect(toastBottom(34, 10)).toBe(66);
  });
  it('a tab bar lifts it above the bar; the keyboard still wins when taller', () => {
    expect(toastBottom(34, 0, [{ height: 83 }])).toBe(115);
    expect(toastBottom(34, 336, [{ height: 83 }])).toBe(368);
    expect(toastBottom(34, 0, [{ height: 0 }])).toBe(66);
  });
  it('a message box is cleared with the keyboard open or closed, whatever the covered tab bar says', () => {
    const box = { height: 60, aboveKeyboard: true };
    expect(toastBottom(34, 0, [box, { height: 0 }])).toBe(92);
    expect(toastBottom(34, 336, [{ height: 83 }, box])).toBe(428);
    expect(toastBottom(34, 336, [{ height: 0, aboveKeyboard: true }])).toBe(368);
  });
});

describe('toastDuration', () => {
  it('short text uses the 3 s floor', () => {
    expect(toastDuration('Reported')).toBe(3000);
  });
  it('grows about 60 ms a character', () => {
    expect(toastDuration('x'.repeat(80))).toBe(4800);
  });
  it('long text is capped at 8 s', () => {
    expect(toastDuration('x'.repeat(400))).toBe(8000);
  });
});

describe('routeToast', () => {
  it('sends to the host and does not warn', () => {
    const host = jest.fn();
    const warn = jest.fn();
    routeToast(host, 'Hi', true, warn);
    expect(host).toHaveBeenCalledWith('Hi');
    expect(warn).not.toHaveBeenCalled();
  });

  it('with no host warns in development, naming the fix', () => {
    const warn = jest.fn();
    routeToast(null, 'Hi', true, warn);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('Mount <ToastProvider>');
  });

  it('with no host stays silent in release builds', () => {
    const warn = jest.fn();
    routeToast(null, 'Hi', false, warn);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('createToastHosts', () => {
  it('the photo viewer takes the toasts while it is open, then the app has them back', () => {
    const hosts = createToastHosts();
    const app = jest.fn();
    const viewer = jest.fn();
    expect(hosts.top()).toBeNull();
    const closeApp = hosts.add(app);
    const closeViewer = hosts.add(viewer);
    expect(hosts.top()).toBe(viewer);
    closeViewer();
    expect(hosts.top()).toBe(app);
    closeApp();
    expect(hosts.top()).toBeNull();
  });
});
