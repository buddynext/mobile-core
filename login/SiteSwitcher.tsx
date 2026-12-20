/**
 * Saved sites with a switcher (K7-2). One row per site, the active one ticked; tap to
 * switch, the trailing button forgets a site. Renders nothing when there are no sites.
 */

import { Pressable, StyleSheet, Text } from 'react-native';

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
          <ListRow
            key={site.siteUrl}
            title={site.name}
            subtitle={host}
            onPress={() => onSelect(site.siteUrl)}
            accessibilityLabel={`${site.name}, ${host}`}
            trailing={
              onRemove ? (
                <Pressable
                  onPress={() => onRemove(site.siteUrl)}
                  accessibilityRole="button"
                  accessibilityLabel={removeLabel}
                  hitSlop={12}
                  style={styles.remove}
                >
                  <Text style={[styles.removeText, { color: colors.ink3 }]}>✕</Text>
                </Pressable>
              ) : undefined
            }
          />
        );
      })}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  remove: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 16 },
});
