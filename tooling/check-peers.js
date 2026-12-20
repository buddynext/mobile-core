#!/usr/bin/env node
/**
 * mobile-core-check-peers: run from an app root. Fails when a required peer of the kit is
 * missing from the app's package.json `dependencies`, or installed outside the kit's range.
 * Optional peers (peerDependenciesMeta.optional) are only listed. Plain Node, no dependencies.
 */
const fs = require('fs');
const path = require('path');

const parse = (v) => {
  const m = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(v || '');
  return m ? [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)] : null;
};
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Simple ranges only: *, x, >=x, ^x, ~x, exact. Anything else counts as satisfied. */
function satisfies(version, range) {
  const v = parse(version);
  const r = parse(range);
  const op = /^\s*(>=|\^|~)/.exec(range || '');
  if (!v || !r || /^\s*(\*|x|latest)?\s*$/.test(range)) return true;
  if (/\|\||\s-\s|[<>]=?\s*\d.*[<>]/.test(range)) return true;
  if (!op) return cmp(v, r) === 0;
  if (op[1] === '>=') return cmp(v, r) >= 0;
  if (cmp(v, r) < 0) return false;
  if (op[1] === '~') return v[0] === r[0] && v[1] === r[1];
  return r[0] > 0 ? v[0] === r[0] : v[1] === r[1];
}

/** @returns {{missing: string[], outOfRange: string[], optional: string[]}} */
function checkPeers(kit, app, installedVersion) {
  const peers = kit.peerDependencies || {};
  const meta = kit.peerDependenciesMeta || {};
  const deps = app.dependencies || {};
  const out = { missing: [], outOfRange: [], optional: [] };
  for (const [name, range] of Object.entries(peers)) {
    const optional = !!(meta[name] && meta[name].optional);
    if (!(name in deps)) {
      (optional ? out.optional : out.missing).push(`${name} (${range})`);
      continue;
    }
    const installed = installedVersion(name);
    if (installed && !satisfies(installed, range)) {
      (optional ? out.optional : out.outOfRange).push(`${name}@${installed} (needs ${range})`);
    }
  }
  return out;
}

function main() {
  const appDir = process.cwd();
  const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const app = read(path.join(appDir, 'package.json'));
  const kitPath = require.resolve('@buddynext/mobile-core/package.json', { paths: [appDir] });
  const kit = read(kitPath);
  const result = checkPeers(kit, app, (name) => {
    try {
      return read(path.join(appDir, 'node_modules', name, 'package.json')).version;
    } catch {
      return null;
    }
  });
  if (result.optional.length) console.log(`Optional peers not satisfied (fine if unused):\n  ${result.optional.join('\n  ')}`);
  if (result.missing.length) console.error(`Missing required peers:\n  ${result.missing.join('\n  ')}`);
  if (result.outOfRange.length) console.error(`Peers outside the kit's range:\n  ${result.outOfRange.join('\n  ')}`);
  process.exit(result.missing.length || result.outOfRange.length ? 1 : 0);
}

if (require.main === module) main();
module.exports = { checkPeers, satisfies };
