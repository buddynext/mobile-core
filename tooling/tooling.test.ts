/**
 * The presets work: each ESLint rule catches what it names and lets the right form through,
 * the jest preset is this repo's own config, and the tsconfig base parses.
 */

import { Linter } from 'eslint';
import { readFileSync } from 'fs';
import { join } from 'path';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const preset = require('./eslint.preset');

const linter = new Linter({ configType: 'flat' });
const config = [
  { languageOptions: { ecmaVersion: 2022, sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } } } },
  ...preset,
];
const messages = (code: string) => linter.verify(code, config, 'sample.jsx').map((m) => m.message);

describe('eslint preset', () => {
  it.each([
    ["import { x } from '@buddynext/mobile-core/theme/primitives';", /kit internals/],
    ["const s = { color: '#7C3AED' };", /raw colours/],
    ['const s = { marginLeft: 8 };', /RTL/],
    ["const s = { textAlign: 'left' };", /RTL/],
    ['const v = <ScrollView>{rows.map((r) => <Row key={r.id} />)}</ScrollView>;', /FlatList/],
  ])('flags %s', (code, message) => {
    expect(messages(code).join('\n')).toMatch(message);
  });

  it.each([
    "import { buildTheme } from '@buddynext/mobile-core';",
    "import { Button } from '@buddynext/mobile-core/ui';",
    "import { resolveBrand } from '@buddynext/mobile-core/brand';",
    "import { ThemeProvider } from '@buddynext/mobile-core/theme/ThemeProvider';",
    "const s = { marginStart: 8, color: colors.ink, label: '#hashtag', textAlign: 'center' };",
    'const props = { left: icon, right: badge };',
    'const v = <FlatList data={rows} renderItem={renderRow} />;',
  ])('allows %s', (code) => {
    expect(messages(code)).toEqual([]);
  });
});

describe('jest and tsconfig presets', () => {
  it('the kit runs on its own jest preset', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    expect(require('../jest.config')).toMatchObject(require('./jest.preset'));
  });

  it('tsconfig.base.json is strict JSON', () => {
    const base = JSON.parse(readFileSync(join(__dirname, 'tsconfig.base.json'), 'utf8'));
    expect(base.compilerOptions.strict).toBe(true);
  });
});
