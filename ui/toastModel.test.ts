import { toastBottom, toastDuration } from './toastModel';

describe('toastBottom', () => {
  it('keyboard closed: safe area plus margin', () => {
    expect(toastBottom(34, 0)).toBe(66);
  });
  it('keyboard open: keyboard height plus margin', () => {
    expect(toastBottom(34, 336)).toBe(368);
  });
  it('never drops below the safe area', () => {
    expect(toastBottom(34, 10)).toBe(66);
  });
});

describe('toastDuration', () => {
  it('short text uses the 3 s floor', () => {
    expect(toastDuration('Reported')).toBe(3000);
  });
  it('grows about 60 ms a character', () => {
    expect(toastDuration('x'.repeat(80))).toBe(4800);
  });
  it('long text is capped at 8 s', () => {
    expect(toastDuration('x'.repeat(400))).toBe(8000);
  });
});
