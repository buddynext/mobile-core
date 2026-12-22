/** Every TextInput in the kit must carry an accessibilityLabel: placeholders are not names. */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const ROOT = path.resolve(__dirname, '..');
const SKIP = new Set(['node_modules', '.git', 'ios', 'docs']);

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      return SKIP.has(e.name) ? [] : sources(full);
    }
    return /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [full] : [];
  });
}

export function unnamedInputs(code: string): string[] {
  const file = ts.createSourceFile('x.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const bad: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText() === 'TextInput') {
      const named = node.attributes.properties.some(
        (p) => ts.isJsxSpreadAttribute(p) || (ts.isJsxAttribute(p) && p.name.getText() === 'accessibilityLabel')
      );
      if (!named) {
        bad.push(`line ${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return bad;
}

it('the scan catches an unnamed TextInput', () => {
  expect(unnamedInputs('const a = <TextInput value="" />;')).toHaveLength(1);
  expect(unnamedInputs('const a = <TextInput accessibilityLabel="x" />;')).toHaveLength(0);
});

it('no kit TextInput lacks an accessibilityLabel', () => {
  const offenders = sources(ROOT).flatMap((f) =>
    unnamedInputs(fs.readFileSync(f, 'utf8')).map((where) => `${path.relative(ROOT, f)} ${where}`)
  );
  expect(offenders).toEqual([]);
});

it('a busy Button keeps its spoken name: the spinner replaces the drawn label', () => {
  const code = fs.readFileSync(path.join(ROOT, 'ui/Button.tsx'), 'utf8');
  const name = code.indexOf('accessibilityLabel={label}');
  expect(name).toBeGreaterThan(-1);
  expect(name).toBeLessThan(code.indexOf('{...pressable}')); // A caller's own name still wins.
});
