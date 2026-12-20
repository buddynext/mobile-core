/** Layout of `AvailableOnWebsite`, pure so it is node-tested. */
export type AvailableOnWebsiteVariant = 'row' | 'inline';

/** 'row' (default) keeps the 16px list-row inset; 'inline' drops it to sit inside a content block. */
export function availableOnWebsiteInset(variant: AvailableOnWebsiteVariant = 'row') {
  return { paddingVertical: 12, paddingHorizontal: variant === 'inline' ? 0 : 16 };
}
