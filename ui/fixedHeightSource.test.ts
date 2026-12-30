/**
 * Source scan: a style may not pin a fixed `height` where scalable text can sit in it - the text
 * is cut in half at the largest accessibility size (Chip had `height: 34`). Use minHeight plus
 * padding. A fixed height is only for pinned text (allowFontScaling off / maxFontSizeMultiplier 1)
 * or a pure icon/shape; those are listed below with the reason. Adding to the list is a review call.
 * Rule is by key, not by "style also holds a <Text>", because the Text is usually a child element
 * the scan cannot tie to the style reliably.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');
const SKIP = new Set(['node_modules', 'ios', 'docs']);

const ALLOWED: Record<string, string> = {
  'ui/FormField.tsx#*': 'multi-line height grows with the text size, scrolls its own text and follows the cursor',
  'ui/Avatar.tsx#*': 'initials pinned (maxFontSizeMultiplier 1)',
  'ui/ReactionPicker.tsx#*': 'emoji pinned (allowFontScaling false)',
  'ui/Badge.tsx#badge': 'count pinned (maxFontSizeMultiplier 1)',
  'ui/OptionCard.tsx#check': 'icon-only tick',
  'ui/ChoiceField.tsx#box': 'checkbox glyph',
  'ui/ScreenHeader.tsx#back': 'icon-only back button',
  'ui/ListSection.tsx#hairline': 'divider',
  'login/LoginScreen.tsx#box': 'checkbox glyph',
  'login/LoginScreen.tsx#close': 'icon-only close button',
  'ui/MediaViewer.tsx#close': 'icon-only close button',
  'ui/ReplyBanner.tsx#cancel': 'icon-only cancel button',
  'ui/DateField.tsx#list': 'five rows, scrolls',
  'ui/DateField.tsx#row': 'one word or number, capped at 26pt in 44',
  'ui/ActionSheet.tsx#handle': 'grab handle shape',
  'ui/Fact.tsx#*': 'icon disc, no text inside',
  'ui/ProgressBar.tsx#*': 'the bar itself, its label is outside',
  'ui/ObjectCard.tsx#*': 'picture or icon tile, no text inside',
  'ui/SiteLogo.tsx#*': 'logo and icon images, no text inside',
  'ui/BootScreen.tsx#icon': 'the app icon image, no text inside',
  'ui/states.tsx#icon': 'icon disc, no text inside',
};

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p);
  }
  return out;
}

/** Every `height:` key (not minHeight/maxHeight/lineHeight) with the style name it sits in. */
export function fixedHeights(src: string): string[] {
  const hits: string[] = [];
  let style = '';
  for (const line of src.split('\n')) {
    const open = line.match(/^\s*(\w+):\s*\{/);
    if (open) style = open[1];
    if (/(^|[\s{,])height:\s/.test(line)) hits.push(open && /\bheight:/.test(line) ? open[1] : style);
  }
  return hits;
}

it('detects a fixed height and ignores minHeight / lineHeight', () => {
  expect(fixedHeights("  chip: { height: 34, borderRadius: 17 },")).toEqual(['chip']);
  expect(fixedHeights('  chip: { minHeight: 34, lineHeight: 20 },')).toEqual([]);
  expect(fixedHeights('  x: {\n    height: 4,\n  },')).toEqual(['x']);
});

it('no kit style pins a height around scalable text', () => {
  const bad: string[] = [];
  for (const file of walk(ROOT)) {
    const rel = path.relative(ROOT, file);
    for (const style of fixedHeights(fs.readFileSync(file, 'utf8'))) {
      if (!(`${rel}#*` in ALLOWED) && !(`${rel}#${style}` in ALLOWED)) bad.push(`${rel}#${style}`);
    }
  }
  expect(bad).toEqual([]);
});

it('ListRow and SiteSwitcher cap row text and keep the host on one line', () => {
  const row = fs.readFileSync(path.join(ROOT, 'ui/ListRow.tsx'), 'utf8');
  expect(row).toMatch(/maxFontSizeMultiplier=\{ROW_TITLE_MAX_SCALE\}/);
  expect(row).toMatch(/subtitleSingleLine === 'tail' \? 'tail' : subtitleSingleLine \? 'middle'/);
  expect(fs.readFileSync(path.join(ROOT, 'login/SiteSwitcher.tsx'), 'utf8')).toMatch(/subtitleSingleLine/);
});

/** Every <Text> tag in `src` that clamps on isLargeText() (the short-label pattern) without a font-scale cap. */
export function uncappedShortLabels(src: string): number {
  return (src.match(/<Text\b[^>]*>/g) ?? []).filter((t) => t.includes('isLargeText()') && !/maxFontSizeMultiplier=\{(\w+_MAX_SCALE|headingMaxScale\(\d+\))\}/.test(t)).length;
}

it('detects a short label without a scale cap', () => {
  expect(uncappedShortLabels('<Text numberOfLines={isLargeText() ? undefined : 1} style={s}>')).toBe(1);
  expect(uncappedShortLabels('<Text numberOfLines={isLargeText() ? undefined : 1} maxFontSizeMultiplier={PILL_LABEL_MAX_SCALE} style={s}>')).toBe(0);
});

/** Full-width titles and subtitles wrap at word breaks in a whole row; ListRow has its own cap test above. */
const FULL_WIDTH_TEXT = new Set(['ui/ScreenHeader.tsx', 'ui/ListRow.tsx']);

it('Chip, Button and SegmentedControl labels carry a scale cap so a word never splits across lines', () => {
  const bad: string[] = [];
  let controls = 0;
  for (const file of walk(ROOT)) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    if (!src.includes('isLargeText()') || FULL_WIDTH_TEXT.has(rel)) continue;
    controls++;
    if (uncappedShortLabels(src)) bad.push(rel);
  }
  expect(bad).toEqual([]);
  expect(controls).toBeGreaterThanOrEqual(3); // Badge, Button, SegmentedControl : the scan must still see them
});
