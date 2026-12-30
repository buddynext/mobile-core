/**
 * BootScreen: what shows while the app starts (fonts, the saved session, the site's config, the age question's
 * answer), the same in every app. The app's own mark, as on the age question and "Connect", with a spinner under it,
 * on the colour the native splash used, so the splash hands over without a flash.
 *
 *   <BootScreen brand={APP_BRAND} />
 *
 * Works outside ThemeProvider: the theme is often not ready this early.
 */
import { ActivityIndicator, Image, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { buildTheme } from '../theme/semantic';
import { radius, space, text } from '../theme/tokens';
import { LOGO_HEIGHT, type AppBrand } from './SiteLogo';

export function BootScreen({ brand }: { brand: AppBrand }) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const { colors } = buildTheme('', scheme);
  return (
    <View style={[styles.fill, { backgroundColor: scheme === 'dark' ? colors.bg : colors.surface }]} testID="boot-screen">
      <View style={styles.mark} accessible accessibilityRole="progressbar" accessibilityLabel={brand.name}>
        <Image source={brand.icon} style={styles.icon} accessible={false} />
        <Text style={[text.label, { color: colors.ink2 }]} numberOfLines={1}>
          {brand.name}
        </Text>
      </View>
      <ActivityIndicator color={colors.ink3} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, padding: space.xl },
  mark: { alignItems: 'center', gap: space.xs },
  icon: { width: LOGO_HEIGHT, height: LOGO_HEIGHT, borderRadius: radius.md },
});
