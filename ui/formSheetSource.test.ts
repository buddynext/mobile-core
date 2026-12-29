/** FormSheet: what makes a long form reachable. Each rule was a real bug in Learnomy or Listora. */
import fs from 'fs';
import path from 'path';

import { scrollToShow } from './formSheetModel';

const src = fs.readFileSync(path.join(__dirname, 'FormSheet.tsx'), 'utf8');

it('limits the height on the keyboard view, and lets the sheet and body shrink inside it', () => {
  expect(src).toMatch(/<KeyboardAvoidingView behavior="padding" style=\{\[styles\.limit, webColumn\]\}>/);
  expect(src).toMatch(/limit: \{ maxHeight: '90%' \}/);
  expect(src).toMatch(/sheet: \{ flexShrink: 1/);
  expect(src).toMatch(/body: \{ flexShrink: 1 \}/);
});

it('hands the scrolling body to the caller', () => {
  expect(src).toMatch(/<ScrollView\s+ref=\{setBody\}/);
  expect(src).toMatch(/scrollRef\.current = view/);
});

it('brings the field being typed in above the keyboard, and leaves a visible one alone', () => {
  // The body is 200 tall from 400; the field sits at 640, behind the keyboard that starts at 600.
  expect(scrollToShow({ offset: 0, top: 400, height: 200, fieldTop: 640, fieldHeight: 60 })).toBe(116);
  expect(scrollToShow({ offset: 50, top: 400, height: 200, fieldTop: 450, fieldHeight: 60 })).toBeNull();
  // Scrolled past it: back up, never above the start.
  expect(scrollToShow({ offset: 90, top: 400, height: 200, fieldTop: 380, fieldHeight: 60 })).toBe(54);
  expect(scrollToShow({ offset: 10, top: 400, height: 200, fieldTop: 390, fieldHeight: 60 })).toBe(0);
  // Taller than the body: its top, where the text starts.
  expect(scrollToShow({ offset: 0, top: 400, height: 200, fieldTop: 450, fieldHeight: 300 })).toBe(50);
  expect(src).toMatch(/onLayout=\{showField\}/);
  // On an iPhone the scroll before this one stops at the old height and leaves the field hidden.
  expect(src).toMatch(/addListener\('keyboardDidShow', showField\)/);
});

it('at large text the subtitle scrolls with the body, so the keyboard leaves the fields room', () => {
  expect(src).toMatch(/\{subtitleScrolls \? null : subtitleText\}/);
  expect(src).toMatch(/subtitleScrolls && subtitleText \? /);
});

it('every way out goes through close(), which waits while busy', () => {
  expect(src).toMatch(/if \(!busy\) onClose\(\)/);
  expect(src).not.toMatch(/(onPress|onRequestClose)=\{onClose\}/);
});
