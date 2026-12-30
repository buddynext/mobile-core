/**
 * The UI kit — the fixed grammar (UX.md §3).
 *
 * Imported by the app and by modules as `@buddynext/mobile-core/ui`. These are React Native
 * components, so this entry is NOT re-exported from the package's node barrel (index.ts) —
 * it would drag react-native into the node test env. The pure decision functions behind
 * them (resolveButtonTreatment, selectAsyncState) ARE on the node barrel and unit-tested.
 *
 * A module picks from this vocabulary; it never draws its own header, button, or state.
 */

export { Button } from './Button';
export { headingMaxScale, isLargeText, RAIL_LABEL_MAX_SCALE } from './largeText';
export { DirectionalIcon } from './DirectionalIcon';
export { QuotedMessage, type QuotedMessageProps } from './QuotedMessage';
export { ReplyBanner, type ReplyBannerProps } from './ReplyBanner';
export { rtlFlip } from './rtlFlip';
export { useIsRTL } from './useIsRTL';
export type { ButtonProps } from './Button';
export { AsyncBoundary } from './AsyncBoundary';
export type { AsyncBoundaryProps } from './AsyncBoundary';
export {
  AccessOnHoldState,
  EmptyState,
  ErrorState,
  InlineSpinner,
  ModuleMissingState,
  OfflineBar,
  OfflineState,
  Skeleton,
} from './states';
export type {
  AccessOnHoldStateProps,
  EmptyStateProps,
  ErrorStateProps,
  ModuleMissingStateProps,
  OfflineStateProps,
  SkeletonProps,
  WebsiteTarget,
} from './states';
export { backOrHome, tabBarLabelStyle } from './navigation';
export { useDraft, useLeaveGuard, useSessionEnded } from './useDraft';
export { describeApiError, errorStatus, isNotFound, serverMessage } from './describeApiError';
export type { ErrorCopy } from './describeApiError';
export { useRefreshControl } from './useRefreshControl';
export type { BackRouter } from './navigation';
export { ConfirmSheetProvider, useConfirm } from './ConfirmSheet';
export type { ConfirmOptions } from './ConfirmSheet';
export { ToastProvider, showToast, useToast, useToastClearance } from './Toast';
export { SheetHosts } from './SheetHosts';
export { WebFrame, webColumn } from './WebFrame';
export { ActionSheet } from './ActionSheet';
export type { ActionSheetProps, SheetAction } from './ActionSheet';
export { CachedImage } from './CachedImage';
export type { CachedImageProps } from './CachedImage';
export { SegmentedControl } from './SegmentedControl';
export type { Segment, SegmentedControlProps } from './SegmentedControl';
export { PromptSheet } from './PromptSheet';
export type { PromptSheetProps } from './PromptSheet';
export { useDebouncedValue } from './useDebouncedValue';
export { useKeyboardVisible } from './useKeyboardVisible';
export { useStartCover } from './useStartCover';
export { useWritingBox, writingBoxSize } from './useWritingBox';
export { useNetworkState } from '../net/useNetworkState';
export { inCard, inSheet, ListSection, Section, sectionPage, SectionTitle } from './ListSection';
export { Fact, IconDisc } from './Fact';
export type { FactProps } from './Fact';
export { Hero } from './Hero';
export type { HeroProps } from './Hero';
export { StatStrip } from './StatStrip';
export type { Stat } from './StatStrip';
export { ActionBar } from './ActionBar';
export { ProgressBar } from './ProgressBar';
export { cardPage, ObjectCard, Thumb } from './ObjectCard';
export type { ObjectCardProps } from './ObjectCard';
export type { ListSectionProps, SectionProps } from './ListSection';
export { Avatar } from './Avatar';
export type { AvatarProps } from './Avatar';
export { HeaderAction, ScreenHeader } from './ScreenHeader';
export type { HeaderActionProps, ScreenHeaderProps } from './ScreenHeader';
export { BootScreen } from './BootScreen';
export { AppBrandMark, SiteBrandTitle, SiteLogo } from './SiteLogo';
export type { AppBrand, SiteLogoProps } from './SiteLogo';
export { brandHeaderParts, fitLogo, pickLogo, siteBrandFrom } from './siteLogoModel';
export type { SiteBrand } from './siteLogoModel';
export { ListRow } from './ListRow';
export type { ListRowProps } from './ListRow';
export { Badge, Chip } from './Badge';
export type { ChipProps } from './Badge';
export { ChipRow } from './ChipRow';
export type { ChipOption, ChipRowProps } from './ChipRow';
export { ChoiceField } from './ChoiceField';
export type { Choice, ChoiceFieldProps } from './ChoiceField';
export { DateField } from './DateField';
export type { DateFieldProps } from './DateField';
export { TagRow } from './TagRow';
export type { Tag, TagRowProps } from './TagRow';
export { FormField } from './FormField';
export type { FormFieldProps } from './FormField';
export { OptionCard } from './OptionCard';
export type { OptionCardProps } from './OptionCard';

export { getUiStrings, setUiStrings, useUiStrings } from './uiStrings';
export type { UiStrings } from './uiStrings';

export type { ButtonVariant } from './buttonStyle';

// 1.6.0: the product gate screen and the website hand-off.
export { AgeGate } from './AgeGate';
export type { AgeGateProps } from './AgeGate';
export { GateScreen } from './GateScreen';
export type { GateScreenProps } from './GateScreen';
export { AvailableOnWebsite } from './AvailableOnWebsite';
export type { AvailableOnWebsiteProps } from './AvailableOnWebsite';
export type { AvailableOnWebsiteVariant } from './availableOnWebsiteStyle';
export { WebsiteRow } from './WebsiteRow';
export type { WebsiteRowProps } from './WebsiteRow';
export { openExternal, openOnWebsite } from '../web/openOnWebsite';
export { openPrivateFile } from '../web/openPrivateFile';

// 1.7.0: error boundaries with Retry.
export { ErrorBoundary, RouteErrorBoundary } from './ErrorBoundary';
export type { ErrorBoundaryProps } from './ErrorBoundary';
export { useNextPage } from './useNextPage';

// 1.10.0: haptics, the reaction picker and skeleton variants.
export { haptic } from './haptics';
export type { HapticKind } from './haptics';
export { ReactionPicker } from './ReactionPicker';
export type { ReactionPickerProps } from './ReactionPicker';
export { normalizeReactions, reactionRows } from './reactionPickerModel';
export type { ReactionOption } from './reactionPickerModel';
export { ChatBubbleSkeleton, DetailSkeleton, GridTileSkeleton, MediaCardSkeleton, ObjectCardSkeleton, Shimmer, SkeletonBlock, StoryRingSkeleton } from './skeletons';
export type { GridTileSkeletonProps, MediaCardSkeletonProps } from './skeletons';

// 1.12.0: share a link; kit-level default for AsyncBoundary's offline bar.
export { shareLink } from './shareLink';
export { setStaleBarDefault } from './asyncState';

// Kit additions (unreleased): system links (mail, phone, sms, maps, authenticator).
export { openSystemLink } from './openSystemLink';
export { systemLinkUrl } from './openSystemLinkModel';
export { SwipeRow } from './SwipeRow';
export type { SwipeAction, SwipeRowProps } from './SwipeRow';
export { RichText } from './RichText';
export type { RichTextImage, RichTextProps } from './RichText';

// Kit batch K: full-screen media viewer, the kit Switch.
export { MediaViewer } from './MediaViewer';
export type { MediaViewerAction, MediaViewerImage, MediaViewerProps } from './MediaViewer';
export { Switch } from './Switch';
export type { SwitchProps } from './Switch';

// Shared UX skeleton: the search box, the form sheet and star ratings.
export { SearchField } from './SearchField';
export type { SearchFieldProps } from './SearchField';
export { FormSheet } from './FormSheet';
export type { FormSheetProps } from './FormSheet';
export { StarRating } from './StarRating';
export type { StarRatingProps } from './StarRating';
