/**
 * Metro bundles a require() only as optional when it sits directly in a try block: the nearest
 * enclosing block is the try's `try { }` (not an `if`, a catch or a function body), within two
 * statements of it. jest and tsc never bundle, so only this scan catches a miss before an app does.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const ROOT = path.resolve(__dirname, '..');
const SKIP = new Set(['node_modules', '.git', 'ios', 'docs']);

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return SKIP.has(entry.name) ? [] : sources(full);
    }
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [full] : [];
  });
}

/** Bare-module require() calls that are not directly inside a try block. */
export function misplacedRequires(code: string, fileName = 'x.ts'): string[] {
  const file = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const bad: string[] = [];
  const perTry = new Map<ts.Node, number>();
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'require' &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0]) &&
      !node.arguments[0].text.startsWith('.')
    ) {
      let statements = 0;
      let ok = false;
      for (let n: ts.Node | undefined = node.parent; n && statements < 3; n = n.parent) {
        if (ts.isBlock(n)) {
          ok = !!n.parent && ts.isTryStatement(n.parent) && n.parent.tryBlock === n;
          break;
        }
        if (ts.isFunctionLike(n)) {
          break;
        }
        if (ts.isStatement(n)) {
          statements += 1;
        }
      }
      if (ok) {
        // Own try per require: a ternary of two requires shares one try, which is the shape Learnomy hit.
        const block = ts.findAncestor(node, ts.isBlock)!;
        perTry.set(block, (perTry.get(block) ?? 0) + 1);
        if (perTry.get(block)! > 1) {
          ok = false;
        }
      }
      if (!ok) {
        const { line } = file.getLineAndCharacterOfPosition(node.getStart());
        bad.push(`${fileName}:${line + 1} require('${node.arguments[0].text}')`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return bad;
}

describe('optional peer requires are Metro-optional', () => {
  it('every bare require() sits directly in its own try block', () => {
    const bad = sources(ROOT).flatMap((f) => misplacedRequires(fs.readFileSync(f, 'utf8'), path.relative(ROOT, f)));
    expect(bad).toEqual([]);
  });

  it('expo-cellular and netinfo are required in their own try', () => {
    const net = fs.readFileSync(path.join(ROOT, 'net/networkState.ts'), 'utf8');
    expect(net).toMatch(/try\s*\{\s*return require\('expo-cellular'\)/);
    expect(net).toMatch(/try\s*\{\s*const mod = require\('@react-native-community\/netinfo'\)/);
  });

  it('flags the 1.11.6 shapes (behind an if, inside a catch)', () => {
    expect(misplacedRequires("try { if (a) { require('x'); } } catch {}")).toHaveLength(1);
    expect(misplacedRequires("try { a(); } catch { require('x'); }")).toHaveLength(1);
    expect(misplacedRequires("try { const m = require('x'); } catch {}")).toEqual([]);
    expect(misplacedRequires("try { return a ? require('x') : require('y'); } catch {}")).toHaveLength(1);
  });
});
