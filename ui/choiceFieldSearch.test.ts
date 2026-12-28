/** Owner, 2026-12-28: a choice with too many options for pills opens a searchable vertical list, never a sideways strip. */
import fs from 'fs';
import path from 'path';
import { matchChoices, pickedText, rememberLabels, SEARCH_FROM, withPicked } from './choiceFieldModel';

const of = (...labels: string[]) => labels.map((label) => ({ label }));

it('finds choices by every typed word, in any case, keeping their order', () => {
  const towns = of('New York', 'York', 'Newark', 'Port Louis');
  expect(matchChoices(towns, '')).toEqual(towns);
  expect(matchChoices(towns, '  york ').map((o) => o.label)).toEqual(['New York', 'York']);
  expect(matchChoices(towns, 'NEW york').map((o) => o.label)).toEqual(['New York']);
  expect(matchChoices(towns, 'paris')).toEqual([]);
});

it('a long or site-searched list is a vertical list with a search box, never a chip strip', () => {
  const src = fs.readFileSync(path.join(__dirname, 'ChoiceField.tsx'), 'utf8');
  expect(SEARCH_FROM).toBeLessThan(100);
  expect(src).toMatch(/const pills = !onSearch && fitsAsPills\(options\)/);
  expect(src).toMatch(/searchable = onSearch !== undefined \|\| options\.length > SEARCH_FROM/);
  expect(src).toMatch(/<SearchField[^>]*onChangeText=\{typed\}/);
  expect(src).toMatch(/listed\.map\(/);
});

it('a picked choice keeps its name and stays untickable when a site search sends other choices', () => {
  const labels = rememberLabels(new Map<string, string>(), [{ value: 'nyc', label: 'New York' }]);
  const found = [{ value: 'par', label: 'Paris' }];
  rememberLabels(labels, found);
  expect(pickedText(['nyc'], labels)).toBe('New York');
  expect(withPicked(found, ['nyc'], labels, true)).toEqual([{ value: 'nyc', label: 'New York' }, ...found]);
  expect(withPicked(found, ['par'], labels, true)).toEqual(found);
  expect(withPicked(found, ['nyc'], labels, false)).toEqual(found);
  expect(pickedText(['never-seen'], labels)).toBe('');
  expect(pickedText(['never-seen', 'nyc'], labels)).toBe('New York');
});

it('closing the list forgets the search, also the site search', () => {
  const src = fs.readFileSync(path.join(__dirname, 'ChoiceField.tsx'), 'utf8');
  expect(src).toMatch(/const close = \(\) => \{\s*setOpen\(false\);\s*if \(query\) typed\(''\);/);
  expect(src).not.toMatch(/setOpen\(false\)\} block/);
  expect(src).toMatch(/onClose=\{close\}/);
});
