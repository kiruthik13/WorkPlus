import { useColorScheme } from 'react-native';
import { useAppStore } from '@/stores/useAppStore';
import { AppTheme, resolveTheme } from '@/theme/useAppTheme';

export function useTheme(): AppTheme {
  const preference = useAppStore((s) => s.themePreference);
  const systemScheme = useColorScheme();
  return resolveTheme(preference, systemScheme);
}
