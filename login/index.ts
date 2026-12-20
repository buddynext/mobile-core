/**
 * `@buddynext/mobile-core/login` (1.7.0): the kit login screen and the saved-sites switcher.
 * React Native components, so they are not on the node barrel; their decisions
 * (`selectDoors`, `passwordErrorMessage`, `siteUrlFromInput`) are, and are tested.
 */

export { LoginScreen } from './LoginScreen';
export type { LoginProduct, LoginScreenProps } from './LoginScreen';
export { SiteSwitcher } from './SiteSwitcher';
export type { SiteSwitcherProps } from './SiteSwitcher';
