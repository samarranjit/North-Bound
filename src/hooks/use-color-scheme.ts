import { useThemePreference } from '@/lib/theme-preference';

/**
 * The app's color scheme: light by default, dark when the student switches it on in Profile.
 * It does not follow the device setting.
 */
export function useColorScheme() {
  return useThemePreference();
}
