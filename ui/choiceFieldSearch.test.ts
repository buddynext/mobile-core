/** Owner, 2026-12-28: a choice with too many options for pills opens a searchable vertical list, never a sideways strip. */
import fs from 'fs';
import path from 'path';
import { matchChoices, SEARCH_FROM } from './choiceFieldModel';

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
