/**
 * Saved sites with a switcher (K7-2). One row per site: its logo (initials without one), its
 * name from the site's /app/config, the host only when it differs from the name, and a check
 * on the current site. Tap to switch; the trailing ✕ forgets a site. Renders nothing when
 * there are no sites.
 */

import { Check, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { siteKey } from '../api/siteKey';
import type { SavedSite } from '../sites/siteStore';
import { useColors } from '../theme/ThemeProvider';
import { Avatar } from '../ui/Avatar';
import { ListRow } from '../ui/ListRow';
import { ListSection } from '../ui/ListSection';
import { useUiStrings } from '../ui/uiStrings';
import { siteHost } from './loginModel';

export interface SiteSwitcherProps {
  sites: SavedSite[];
  onSelect: (siteUrl: string) => void;
  onRemove?: (siteUrl: string) => void;
  title?: string;
  /** The site the member is on now: its row carries a check. */
  currentSiteUrl?: string | null;
}

export function SiteSwitcher({ sites, onSelect, onRemove, title, currentSiteUrl }: SiteSwitcherProps) {
  const colors = useColors();
  const strings = useUiStrings();
  if (sites.length === 0) {
    return null;
  }
  const currentKey = currentSiteUrl ? siteKey(currentSiteUrl) : null;
  return (
    <ListSection title={title ?? strings.loginSavedSites}>
      {sites.map((site) => {
        const host = siteHost(site.siteUrl);
        // A site saved before its config had a name was stored under its host: say it once.
        const subtitle = site.name.toLowerCase() === host.toLowerCase() ? undefined : host;
        const current = currentKey !== null && siteKey(site.siteUrl) === currentKey;
        const removeLabel = strings.loginRemoveSite.replace('{site}', site.name);
        return (
          <ListRow
            key={site.siteUrl}
            title={site.name}
            subtitle={subtitle}
            subtitleSingleLine
            // The square Site Icon, else the initials: a wide logo cropped into a circle reads as nothing.
            leading={<Avatar uri={site.icon || null} name={site.name} size={40} />}
            onPress={() => onSelect(site.siteUrl)}
            accessibilityLabel={[site.name, subtitle, current ? strings.loginCurrentSite : undefined].filter(Boolean).join(', ')}
            trailing={
              current || onRemove ? (
                <View style={styles.trailing}>
                  {current ? <Check size={20} color={colors.accentInk} strokeWidth={2.5} /> : null}
                  {onRemove ? (
                    <Pressable onPress={() => onRemove(site.siteUrl)} accessibilityRole="button" accessibilityLabel={removeLabel} style={styles.remove}>
                      <X size={18} color={colors.ink3} />
                    </Pressable>
                  ) : null}
                </View>
              ) : undefined
            }
          />
        );
      })}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // The 18pt icon sits 13pt inside its 44pt tap box: give those back, so the ✕ lines up with the row's end and the name gets the room.
  remove: { marginEnd: -13, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
