const { checkStandard } = require('./check-standard');

const ID = '11111111-2222-3333-4444-555555555555';
const appJson = { expo: { updates: { url: `https://u.expo.dev/${ID}` }, extra: { eas: { projectId: ID } } } };
const good = [
  {
    path: 'app/_layout.tsx',
    src: "import { ErrorBoundary } from '@buddynext/mobile-core/ui';\nexport default () => <Stack screenLayout={({ children }) => <ErrorBoundary>{children}</ErrorBoundary>} />;",
  },
  { path: 'lib/sites.ts', src: "export const sites = createSiteStore({ storage: AsyncStorage, key: 'x.sites' });" },
  { path: 'lib/boot.ts', src: "import { sites as saved } from './sites';\nexport const boot = () => saved.getState().hydrate();" },
  {
    path: 'lib/queryClient.ts',
    src: "import { QueryClient } from '@tanstack/react-query';\n// retry: 3 in a comment is fine, so is Alert.alert(\nexport const qc = new QueryClient({ defaultOptions: { queries: { retry: shouldRetryQuery } } });",
  },
  { path: 'features/a.ts', src: "import { useQuery } from '@tanstack/react-query';\nuseQuery({ queryKey: ['a'], retry: false });\nconst url = 'https://x.com/y';" },
];
const rules = (sources: { path: string; src: string }[], json: unknown = appJson, allow = '') =>
  checkStandard(sources, json, allow).map((f: { rule: string }) => f.rule);
const swap = (path: string, src: string) => good.map((f) => (f.path === path ? { path, src } : f));

describe('check-standard', () => {
  it('passes an app that follows the standard', () => {
    expect(checkStandard(good, appJson)).toEqual([]);
  });

  it('follows a root layout that re-exports another file', () => {
    const src = good[0].src;
    const files = [...swap('app/_layout.tsx', "export { default } from '@/lib/RootLayout';"), { path: 'lib/RootLayout.tsx', src }];
    expect(rules(files)).toEqual([]);
  });

  it('accepts the expo-router re-export of the kit boundary', () => {
    expect(rules(swap('app/_layout.tsx', "export { RouteErrorBoundary as ErrorBoundary } from '@buddynext/mobile-core/ui';"))).toEqual([]);
  });

  it.each([
    ['an own boundary', "import RouteError from '@/lib/route-error';\nexport { RouteError as ErrorBoundary };"],
    ['an import never used', "import { ErrorBoundary } from '@buddynext/mobile-core/ui';\nexport default () => <Stack />;"],
  ])('fails %s', (_name, src) => {
    expect(rules(swap('app/_layout.tsx', src))).toEqual(['error-boundary']);
  });

  it('fails a site store with no storage, or never hydrated', () => {
    expect(rules(swap('lib/sites.ts', "export const sites = createSiteStore({ key: 'x' });"))).toEqual(['sites-store']);
    expect(rules(swap('lib/boot.ts', 'export const boot = () => settings.getState().hydrate();'))).toEqual(['sites-store']);
    expect(rules(good.filter((f) => f.path !== 'lib/sites.ts'))).toEqual(['sites-store']);
  });

  it('counts a hydrate() through a parameter typed SiteStore', () => {
    expect(rules(swap('lib/boot.ts', 'export const boot = (list: SiteStore) => list.getState().hydrate();'))).toEqual([]);
  });

  it('fails Alert, imported or called', () => {
    expect(rules([...good, { path: 'a.tsx', src: "import { Alert, View } from 'react-native';" }])).toEqual(['alert']);
    expect(rules([...good, { path: 'b.tsx', src: "RN.Alert.alert('x');" }])).toEqual(['alert']);
  });

  it('fails a client without shouldRetryQuery, and a query that retries more', () => {
    expect(rules(swap('lib/queryClient.ts', 'export const qc = new QueryClient({ defaultOptions: { queries: { retry: 2 } } });'))).toEqual(['query-retry']);
    expect(rules(swap('features/a.ts', "import { useQuery } from '@tanstack/react-query';\nuseQuery({ retry: 3 });"))).toEqual(['query-retry']);
    const wrapped = 'new QueryClient({ defaultOptions: { queries: { retry: (n, e) => !gone(e) && shouldRetryQuery(n, e) } } });';
    expect(rules(swap('lib/queryClient.ts', wrapped))).toEqual([]);
  });

  it('fails a timer unless the allowlist names the file with a reason', () => {
    const files = [...good, { path: 'features/chat.ts', src: 'setInterval(check, 15_000);\nuseQuery({ refetchInterval: 15_000 });' }];
    expect(rules(files)).toEqual(['interval', 'interval']);
    expect(rules(files, appJson, '# timers\ninterval features/chat.ts  # rule 4 conversation exception')).toEqual([]);
    expect(rules(files, appJson, 'interval features/chat.ts')).toEqual(['interval', 'interval', 'allowlist']);
  });

  it('fails a missing or wrong updates url', () => {
    expect(rules(good, { expo: { extra: { eas: { projectId: ID } } } })).toEqual(['updates-url']);
    expect(rules(good, { expo: { updates: { url: 'https://u.expo.dev/other' }, extra: { eas: { projectId: ID } } } })).toEqual(['updates-url']);
  });
});
