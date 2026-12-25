import { writingBoxSize } from './useWritingBox';

describe('writingBoxSize', () => {
  it('fills what is left above the keyboard, and no more', () => {
    expect(writingBoxSize(140, 400, 110)).toEqual({ minHeight: 140, maxHeight: 290 });
  });
  it('gives up its least height when the keyboard leaves less than that', () => {
    expect(writingBoxSize(240, 280, 80)).toEqual({ minHeight: 200, maxHeight: 200 });
  });
  it('stays usable when the page has almost no room', () => {
    expect(writingBoxSize(140, 200, 190)).toEqual({ minHeight: 120, maxHeight: 120 });
  });
  it('has no limit before the page is measured', () => {
    expect(writingBoxSize(140, 0, 0)).toEqual({ minHeight: 140 });
  });
});
