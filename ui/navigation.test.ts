import { backOrHome } from './navigation';

function fakeRouter(canGoBack: boolean) {
  const calls: string[] = [];
  return {
    calls,
    canGoBack: () => canGoBack,
    back: () => calls.push('back'),
    replace: (href: string) => calls.push(`replace:${href}`),
  };
}

test('goes back when there is history', () => {
  const r = fakeRouter(true);
  backOrHome(r);
  expect(r.calls).toEqual(['back']);
});

test('replaces to home when opened cold (push or deep link)', () => {
  const r = fakeRouter(false);
  backOrHome(r);
  expect(r.calls).toEqual(['replace:/']);
});

test('honours a custom home route', () => {
  const r = fakeRouter(false);
  backOrHome(r, '/(tabs)');
  expect(r.calls).toEqual(['replace:/(tabs)']);
});
