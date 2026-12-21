/** FormField: the Show/Hide toggle is a real 44pt target, the input takes a ref, errors outline in danger. */
import fs from 'fs';
import path from 'path';

const src = fs.readFileSync(path.join(__dirname, 'FormField.tsx'), 'utf8');

it('Show/Hide is a 44x44 target with no hitSlop stand-in', () => {
  expect(src).toMatch(/toggle: \{[^}]*minHeight: 44, minWidth: 44/);
  expect(src).not.toMatch(/hitSlop/);
});

it('passes inputRef to the TextInput and outlines an error in the danger token', () => {
  expect(src).toMatch(/ref=\{inputRef\}/);
  expect(src).toMatch(/const borderColor = error \? colors\.danger/);
});
