import { AVAILABLE_ON_WEBSITE_TEST_ID, availableOnWebsiteInset } from './availableOnWebsiteStyle';

describe('availableOnWebsiteInset', () => {
  it("defaults to 'row': the 16px row inset, unchanged", () => {
    expect(availableOnWebsiteInset()).toEqual({ paddingVertical: 12, paddingHorizontal: 16 });
    expect(availableOnWebsiteInset('row')).toEqual(availableOnWebsiteInset());
  });
  it("'inline' drops the side inset only", () => {
    expect(availableOnWebsiteInset('inline')).toEqual({ paddingVertical: 12, paddingHorizontal: 0 });
  });
});

describe('AVAILABLE_ON_WEBSITE_TEST_ID', () => {
  it('is the stable default e2e id', () => {
    expect(AVAILABLE_ON_WEBSITE_TEST_ID).toBe('available-on-website');
  });
});
