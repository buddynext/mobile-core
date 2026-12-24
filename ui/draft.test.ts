import { isDirty, withoutSaved } from './draft';

it('a reload under a typed field keeps it and still counts as unsaved', () => {
  expect(isDirty({ title: 'Changed on the site', summary: 'old' }, { summary: 'new' })).toBe(true);
});

it('typing back the saved value is not a change', () => {
  expect(isDirty({ entries: [{ a: '1' }] }, { entries: [{ a: '1' }] })).toBe(false);
});

it('after a save, a field typed in again meanwhile stays', () => {
  expect(withoutSaved({ title: 'A', summary: 'second' }, { title: 'A', summary: 'first' })).toEqual({ summary: 'second' });
});
