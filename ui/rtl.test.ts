/**
 * RTL guards (1.11.4): directional icons go through DirectionalIcon, and kit UI uses
 * start/end instead of left/right margins and padding.
 */
import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { rtlFlip } from './rtlFlip';

const root = join(__dirname, '..');

function files(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) files(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}
const kit = [...files(join(root, 'ui')), ...files(join(root, 'login'))].filter((f) => !f.endsWith('DirectionalIcon.tsx'));

// Lucide icons that point somewhere. Symmetric ones (Check, X, Heart, ExternalLink) are not listed.
const DIRECTIONAL = [
  'ChevronLeft', 'ChevronRight', 'ChevronsLeft', 'ChevronsRight', 'ArrowLeft', 'ArrowRight', 'ArrowBigLeft', 'ArrowBigRight',
  'ArrowLeftToLine', 'ArrowRightToLine', 'MoveLeft', 'MoveRight', 'Send', 'SendHorizontal', 'Reply', 'ReplyAll', 'Forward',
  'Undo', 'Undo2', 'Redo', 'Redo2', 'CornerUpLeft', 'CornerUpRight', 'CornerDownLeft', 'CornerDownRight',
  'SkipBack', 'SkipForward', 'StepBack', 'StepForward', 'LogIn', 'LogOut',
];
// An icon in code (a JSX tag, a prop value, or a lucide import), not the same word in copy ("Send me a new link").
const NAME = new RegExp(`(<|\\{\\s*|import\\s*\\{[^}]*\\b)(${DIRECTIONAL.join('|')})\\b`);

describe('rtlFlip', () => {
  it('mirrors only in RTL', () => {
    expect(rtlFlip(true)).toEqual({ transform: [{ scaleX: -1 }] });
    expect(rtlFlip(false)).toEqual({ transform: [{ scaleX: 1 }] });
  });
});

describe('RTL source scan', () => {
  it('wraps every directional lucide icon in DirectionalIcon', () => {
    const bad = kit.filter((f) => {
      const s = readFileSync(f, 'utf8');
      return NAME.test(s) && !/<DirectionalIcon\b/.test(s);
    });
    expect(bad.map((f) => relative(root, f))).toEqual([]);
  });

  it('uses marginStart/End and paddingStart/End, not left/right (allow with an `rtl-ok:` comment on the line)', () => {
    const bad: string[] = [];
    for (const f of kit) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/\b(margin|padding)(Left|Right)\b/.test(line) && !/rtl-ok:/.test(line)) bad.push(`${relative(root, f)}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
});
