#!/usr/bin/env node
/**
 * mobile-core-check-standard: run from an app root (the folder with app.json). Fails when the app's
 * source breaks a rule of docs/APP-STANDARD.md that a source read can prove. Plain Node, no dependencies.
 *
 *   error-boundary  the root layout wraps screens in the kit's ErrorBoundary / RouteErrorBoundary (rule 10)
 *   sites-store     saved sites come from the kit's createSiteStore with a storage, hydrated at start-up
 *   alert           no Alert from react-native: it is silent on web; use the kit's ConfirmSheet / toast
 *   query-retry     the QueryClient retries with shouldRetryQuery; a query may only turn retry off (rule 5)
 *   interval        no setInterval / refetchInterval: refresh on focus, pull, foreground or push (rule 4)
 *   updates-url     app.json expo.updates.url is https://u.expo.dev/<extra.eas.projectId> (OTA updates)
 *
 * Genuine exceptions go in `.app-standard-allow` at the app root, one per line, reason required:
 *   interval features/messages/screens/conversation-screen.tsx  # rule 4 conversation exception, 15 s
 * ponytail: an allow line covers the whole file for that rule, not one line; list a file again if it grows a second case.
 */
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', 'ios', 'android', 'dist', 'build', 'docs', 'tests', '__tests__', '__mocks__', 'scripts', 'harness', 'qa', 'e2e', 'coverage']);
const KIT = /from\s+['"]@buddynext\/mobile-core(?:\/ui)?['"]/;

/** Comments out, line numbers kept. `//` after a colon or quote is a URL, not a comment. */
const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

const lineOf = (src, index) => src.slice(0, index).split('\n').length;

function* matches(files, re) {
  for (const f of files) {
    for (const m of f.code.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))) {
      yield { file: f.path, line: lineOf(f.code, m.index), m };
    }
  }
}

/**
 * @param {{path: string, src: string}[]} sources app source files, paths relative to the app root
 * @param {any} appJson parsed app.json
 * @param {string} allowText contents of .app-standard-allow ('' when absent)
 * @returns {{rule: string, where: string, message: string}[]} what fails, after the allowlist
 */
function checkStandard(sources, appJson, allowText = '') {
  const files = sources.map((s) => ({ ...s, code: stripComments(s.src) }));
  const byPath = new Map(files.map((f) => [f.path, f]));
  const out = [];
  const fail = (rule, where, message) => out.push({ rule, where, message });

  // error-boundary: the root layout (or the file it re-exports) imports the kit boundary and uses it.
  let root = byPath.get('app/_layout.tsx');
  const reexport = root && /export\s*\{\s*default\s*\}\s*from\s*['"](?:@\/|\.\.?\/)?([^'"]+)['"]/.exec(root.code);
  if (reexport) root = files.find((f) => f.path.replace(/\.tsx?$/, '').endsWith(reexport[1].replace(/^\.\.?\//, ''))) || root;
  const kitImport = root && [...root.code.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@buddynext\/mobile-core(?:\/ui)?['"]/g)].map((m) => m[1]).join(',');
  const used =
    kitImport && /\b(Route)?ErrorBoundary\b/.test(kitImport) && /<(Route)?ErrorBoundary\b|\bRouteErrorBoundary\s+as\s+ErrorBoundary\b/.test(root.code);
  const reexported = root && /export\s*\{\s*RouteErrorBoundary\s+as\s+ErrorBoundary\s*\}\s*from\s*['"]@buddynext\/mobile-core(?:\/ui)?['"]/.test(root.code);
  if (!root) fail('error-boundary', 'app/_layout.tsx', 'no root layout found');
  else if (!used && !reexported)
    fail('error-boundary', root.path, "the root layout does not wrap screens in the kit's ErrorBoundary or RouteErrorBoundary (@buddynext/mobile-core/ui)");

  // sites-store: one kit store with a storage, and its hydrate() called.
  const stores = [...matches(files, /export\s+const\s+(\w+)\s*=\s*createSiteStore\(\s*\{([^}]*)\}/)];
  if (!stores.length) fail('sites-store', '(app)', "saved sites must come from the kit's createSiteStore({ storage, key })");
  for (const s of stores) {
    if (!/\bstorage\s*:/.test(s.m[2])) fail('sites-store', `${s.file}:${s.line}`, 'createSiteStore needs a persistent storage');
    const name = s.m[1];
    const names = new Set([name]);
    for (const f of files) {
      for (const a of f.code.matchAll(new RegExp(`\\b${name}\\s+as\\s+(\\w+)`, 'g'))) names.add(a[1]);
      for (const p of f.code.matchAll(/\b(\w+)\s*:\s*SiteStore\b/g)) names.add(p[1]);
    }
    const hydrated = [...matches(files, /\b(\w+)\.getState\(\)\.hydrate\(\)/)].some((h) => names.has(h.m[1]));
    if (!hydrated) fail('sites-store', `${s.file}:${s.line}`, `${name}.getState().hydrate() is never called: read saved sites at start-up`);
  }

  // alert: neither the import nor the call.
  for (const h of matches(files, /import\s*\{[^}]*\bAlert\b[^}]*\}\s*from\s*['"]react-native['"]|\bAlert\.alert\(/))
    fail('alert', `${h.file}:${h.line}`, "Alert is silent on web: use the kit's ConfirmSheet or toast");

  // query-retry: the client uses shouldRetryQuery; no query turns retries up.
  for (const q of matches(files, /new\s+QueryClient\(/)) {
    const f = byPath.get(q.file);
    if (!/retry\s*:\s*(shouldRetryQuery\b|\([^)]*\)\s*=>[^,\n]*shouldRetryQuery\()/.test(f.code))
      fail('query-retry', `${q.file}:${q.line}`, 'the QueryClient must use retry: shouldRetryQuery (or a function that calls it)');
  }
  const rq = files.filter((f) => /from\s+['"]@tanstack\/react-query['"]/.test(f.code));
  for (const h of matches(rq, /\bretry\s*:\s*(true\b|[1-9])/))
    fail('query-retry', `${h.file}:${h.line}`, 'a query may set retry: false, never more retries than shouldRetryQuery');

  // interval: no timers that refresh data.
  for (const h of matches(files, /\bsetInterval\(|\brefetchInterval\s*:\s*(?!false\b)/))
    fail('interval', `${h.file}:${h.line}`, 'no polling timers: refresh on focus, pull, foreground or push (APP-STANDARD rule 4); a clock tick or the 15 s conversation check goes in .app-standard-allow');

  // updates-url
  const expo = (appJson && appJson.expo) || {};
  const id = expo.extra && expo.extra.eas && expo.extra.eas.projectId;
  const url = expo.updates && expo.updates.url;
  if (!id || url !== `https://u.expo.dev/${id}`)
    fail('updates-url', 'app.json', `expo.updates.url must be https://u.expo.dev/${id || '<extra.eas.projectId>'} so builds take over-the-air updates`);

  // allowlist: "<rule> <path>  # reason"
  const allow = [];
  allowText.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const m = /^(\S+)\s+(\S+)\s+#\s*\S/.exec(line);
    if (!m) fail('allowlist', `.app-standard-allow:${i + 1}`, 'each line is "<rule> <path>  # reason"');
    else allow.push({ rule: m[1], file: m[2] });
  });
  return out.filter((o) => !allow.some((a) => a.rule === o.rule && o.where.split(':')[0] === a.file));
}

function collect(dir, rel = '') {
  const found = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) found.push(...collect(dir, p));
    } else if (/\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts')) {
      found.push({ path: p, src: fs.readFileSync(path.join(dir, p), 'utf8') });
    }
  }
  return found;
}

function main() {
  const dir = process.cwd();
  const read = (f, fallback) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : fallback);
  const failures = checkStandard(collect(dir), JSON.parse(read('app.json', '{}')), read('.app-standard-allow', ''));
  for (const f of failures) console.error(`${f.rule}  ${f.where}  ${f.message}`);
  console.log(failures.length ? `App standard: ${failures.length} failing` : 'App standard: pass');
  process.exit(failures.length ? 1 : 0);
}

if (require.main === module) main();
module.exports = { checkStandard, stripComments };
