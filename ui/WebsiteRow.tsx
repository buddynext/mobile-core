/**
 * WebsiteRow — a link row that opens a page of the connected site in the in-app browser.
 * The URL is checked first (`resolveWebsiteUrl`); a path that would leave the site renders
 * the plain `AvailableOnWebsite` text instead of a control that cannot work.
 */

import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react-native';

import { useColors } from '../theme/ThemeProvider';
import { resolveWebsiteUrl } from '../web/resolveWebsiteUrl';
import { openOnWebsite } from '../web/openOnWebsite';
import { AvailableOnWebsite } from './AvailableOnWebsite';
import { ListRow } from './ListRow';
import { useUiStrings } from './uiStrings';

export interface WebsiteRowProps {
  siteUrl: string;
  path: string;
  /** Row title; defaults to the kit's "Open on the website". */
  title?: string;
  /** An IconDisc, where the rows around it have one. */
  leading?: ReactNode;
  /** e2e id for the plain-text fallback (see `AvailableOnWebsite`). */
  testID?: string;
}

export function WebsiteRow({ siteUrl, path, title, leading, testID }: WebsiteRowProps) {
  const colors = useColors();
  const strings = useUiStrings();
  if (!resolveWebsiteUrl(siteUrl, path)) {
    return <AvailableOnWebsite title={title} testID={testID} />;
  }
  return (
    <ListRow
      title={title ?? strings.openOnWebsite}
      leading={leading}
      // The icon says it to the eye.
      accessibilityLabel={title ? `${title}, ${strings.openOnWebsite}` : undefined}
      accessory={<ExternalLink size={20} color={colors.ink3} />}
      onPress={() => void openOnWebsite(siteUrl, path)}
    />
  );
}
