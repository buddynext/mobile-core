/** FormSheet: what makes a long form reachable. Each rule was a real bug in Learnomy or Listora. */
import fs from 'fs';
import path from 'path';

const src = fs.readFileSync(path.join(__dirname, 'FormSheet.tsx'), 'utf8');

it('limits the height on the keyboard view, and lets the sheet and body shrink inside it', () => {
  expect(src).toMatch(/<KeyboardAvoidingView behavior="padding" style=\{styles\.limit\}>/);
  expect(src).toMatch(/limit: \{ maxHeight: '90%' \}/);
  expect(src).toMatch(/sheet: \{ flexShrink: 1/);
  expect(src).toMatch(/body: \{ flexShrink: 1 \}/);
});

it('hands the scrolling body to the caller', () => {
  expect(src).toMatch(/<ScrollView\s+ref=\{scrollRef\}/);
});

it('every way out goes through close(), which waits while busy', () => {
  expect(src).toMatch(/if \(!busy\) onClose\(\)/);
  expect(src).not.toMatch(/(onPress|onRequestClose)=\{onClose\}/);
});
