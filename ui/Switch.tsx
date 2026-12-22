/**
 * Switch — the platform switch in the kit's colours: accent track when on, a 3:1 track when off,
 * and an explicit near-white thumb (react-native-web otherwise draws a teal one on the accent).
 * No role is set here: the platform sets it, and a second one on web is an extra, unnamed switch.
 * Put it in a ListRow's `trailing`; give it the row's title as its accessibilityLabel.
 */

import { Switch as RNSwitch, type SwitchProps as RNSwitchProps } from 'react-native';

import { useColors } from '../theme/ThemeProvider';
import { switchColors } from './switchColors';

export type SwitchProps = Omit<RNSwitchProps, 'trackColor' | 'thumbColor' | 'ios_backgroundColor'>;

export function Switch(props: SwitchProps) {
  const c = switchColors(useColors());
  return (
    <RNSwitch
      {...props}
      trackColor={{ true: c.trackOn, false: c.trackOff }}
      thumbColor={c.thumb}
      ios_backgroundColor={c.trackOff}
      // react-native-web reads these two; native ignores them.
      {...({ activeThumbColor: c.thumb } as object)}
    />
  );
}
