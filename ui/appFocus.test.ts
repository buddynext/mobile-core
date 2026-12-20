import { bindAppStateToFocus, createResumeRefetcher } from './appFocus';

describe('createResumeRefetcher', () => {
  it('a focused screen refetches on resume', () => {
    const refetch = jest.fn();
    const onChange = createResumeRefetcher({ isFocused: () => true, refetch });
    onChange('inactive');
    onChange('active'); // a control-centre pull is not a resume
    expect(refetch).not.toHaveBeenCalled();
    onChange('background');
    onChange('active');
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('an unfocused screen does not', () => {
    const refetch = jest.fn();
    const onChange = createResumeRefetcher({ isFocused: () => false, refetch });
    onChange('background');
    onChange('active');
    expect(refetch).not.toHaveBeenCalled();
  });
});

describe('bindAppStateToFocus', () => {
  it('tells the focus manager when the app is active, and unsubscribes', () => {
    let emit: (s: string) => void = () => undefined;
    const remove = jest.fn();
    const appState = { currentState: 'active', addEventListener: (_: 'change', l: (s: string) => void) => ((emit = l), { remove }) };
    const seen: (boolean | undefined)[] = [];
    let cleanup: (() => void) | void = undefined;
    bindAppStateToFocus({ setEventListener: (setup) => void (cleanup = setup((f) => seen.push(f))) }, appState);
    emit('background');
    emit('active');
    expect(seen).toEqual([false, true]);
    (cleanup as unknown as () => void)();
    expect(remove).toHaveBeenCalled();
  });
});

describe('AppStateLike (1.8.4)', () => {
  it('accepts a currentState of undefined', () => {
    const focusManager = { setEventListener: jest.fn((setup) => setup(jest.fn())) };
    const appState = { currentState: undefined, addEventListener: () => ({ remove: jest.fn() }) };
    expect(() => bindAppStateToFocus(focusManager, appState)).not.toThrow();
  });
});
