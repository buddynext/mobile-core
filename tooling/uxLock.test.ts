import { brokenRules } from './uxLock';

it('catches a flat screen', () => {
  expect(brokenRules("<ListRow title='x' />; const s = { t: { fontSize: 15, fontWeight: '700' } }")).toEqual([
    'text sizes come from the text roles',
    'weights come from the text roles',
    'content sits on a surface',
    'rows sit in a card or a sheet',
  ]);
});

it("accepts the kit's surfaces and an app's own card", () => {
  expect(brokenRules('<ListSection><ListRow /></ListSection>')).toEqual([]);
  expect(brokenRules('<JobCard />', /JobCard/)).toEqual([]);
});
