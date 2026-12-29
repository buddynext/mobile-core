/**
 * The optional-peer set in package.json must match how the source loads each peer, so a peer
 * the kit imports at start can never be marked optional again (1.11.3: expo-crypto crashed a
 * Release build at launch because it was optional but imported eagerly on the login path).
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

/** Loaded with require() inside a function, so a missing one degrades instead of crashing. */
const LAZY = [
  'expo-age-range', 'expo-file-system', 'expo-haptics', 'expo-image', 'expo-network', 'expo-cellular', 'expo-modules-core', 'expo-localization',
  'react-native-mmkv', '@react-native-async-storage/async-storage', '@react-native-community/netinfo',
];
/** Imported statically, but only by an opt-in entry (/push, /i18n, /offline) the app chooses to import. */
const OPT_IN = ['expo-notifications', 'i18next', 'react-i18next', '@tanstack/react-query-persist-client', '@tanstack/query-async-storage-persister'];
const OPT_IN_FILES = [/^push\//, /^i18n\//, /^cache\/sitePersister\.ts$/];
/** Only `import type`: erased at build time. */
const TYPE_ONLY = ['@tanstack/react-query'];

function sources(dir = root, out: string[] = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.') || e.name === 'typecheck' || e.name === 'fixtures') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.(test|d)\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Static value imports (not `import type`) of `peer`, as repo-relative file paths. */
function staticImporters(peer: string): string[] {
  const re = new RegExp(`^\\s*(import|export)\\s+(?!type\\b)[^;]*?from\\s+'${peer.replace(/[/@.-]/g, '\\$&')}(/[^']*)?'`, 'm');
  return sources()
    .filter((f) => re.test(fs.readFileSync(f, 'utf8')))
    .map((f) => path.relative(root, f));
}
const requires = (peer: string) =>
  sources().some((f) => fs.readFileSync(f, 'utf8').includes(`require('${peer}')`));

const optional = Object.entries(pkg.peerDependenciesMeta || {})
  .filter(([, v]: any) => v.optional)
  .map(([k]) => k)
  .sort();

describe('peer dependency contract', () => {
  it('optional peers are exactly the lazy, opt-in and type-only ones', () => {
    expect(optional).toEqual([...LAZY, ...OPT_IN, ...TYPE_ONLY].sort());
  });
  it('every peer is declared in peerDependencies', () => {
    for (const p of [...LAZY, ...OPT_IN, ...TYPE_ONLY]) expect(pkg.peerDependencies).toHaveProperty(p);
  });
  it.each(LAZY)('%s is never imported statically and is required lazily', (peer) => {
    expect(staticImporters(peer)).toEqual([]);
    expect(requires(peer)).toBe(true);
  });
  it.each(OPT_IN)('%s is imported statically only from an opt-in entry', (peer) => {
    const files = staticImporters(peer);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(OPT_IN_FILES.some((r) => r.test(f))).toBe(true);
  });
  it.each(TYPE_ONLY)('%s is only imported as a type', (peer) => {
    expect(staticImporters(peer)).toEqual([]);
  });
  it('every other peer is required: nothing optional is imported on the start path', () => {
    const required = Object.keys(pkg.peerDependencies).filter((p) => !optional.includes(p));
    expect(required.sort()).toEqual(
      ['expo-constants', 'expo-crypto', 'expo-secure-store', 'expo-web-browser', 'lucide-react-native', 'react', 'react-native', 'react-native-safe-area-context'],
    );
  });
});
