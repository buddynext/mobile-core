/**
 * Saved sites with a switcher (K7-2). One row per site, the active one ticked; tap to
 * switch, the trailing button forgets a site. Renders nothing when there are no sites.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SavedSite } from '../sites/siteStore';
import { useColors } from '../theme/ThemeProvider';
import { ListRow } from '../ui/ListRow';
import { ListSection } from '../ui/ListSection';
import { useUiStrings } from '../ui/uiStrings';

export interface SiteSwitcherProps {
  sites: SavedSite[];
  /** Reserved for a selected mark; not drawn yet. */
  onSelect: (siteUrl: string) => void;
  onRemove?: (siteUrl: string) => void;
  title?: string;
}

export function SiteSwitcher({ sites, onSelect, onRemove, title }: SiteSwitcherProps) {
  const colors = useColors();
  const strings = useUiStrings();
  if (sites.length === 0) {
    return null;
  }
  return (
    <ListSection title={title ?? strings.loginSavedSites}>
      {sites.map((site) => {
        const host = site.siteUrl.replace(/^https?:\/\//, '');
        const removeLabel = strings.loginRemoveSite.replace('{site}', site.name);
        return (
          <View key={site.siteUrl} style={styles.line}>
            <View style={styles.fill}>
              <ListRow
                title={site.name}
                subtitle={host}
                subtitleSingleLine
                onPress={() => onSelect(site.siteUrl)}
                accessibilityLabel={`${site.name}, ${host}`}
              />
            </View>
            {onRemove ? (
              // A sibling of the row, not its trailing: a button inside the row's button is invalid DOM on web.
              <Pressable
                onPress={() => onRemove(site.siteUrl)}
                accessibilityRole="button"
                accessibilityLabel={removeLabel}
                hitSlop={12}
                style={styles.remove}
              >
                <Text style={[styles.removeText, { color: colors.ink3 }]}>✕</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  remove: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 16 },
});
