/** haptic() without the optional expo-haptics peer (not installed in the kit): a quiet no-op. */
import { haptic } from './haptics';

it('resolves without expo-haptics installed', async () => {
  await expect(haptic('success')).resolves.toBeUndefined();
});
