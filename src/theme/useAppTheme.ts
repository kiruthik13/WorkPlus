import { useColorScheme } from 'react-native';
import { DARK_COLORS, LIGHT_COLORS, ThemeColors, ThemeMode } from './tokens';

export interface AppTheme {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
}

export function resolveTheme(preference: 'system' | ThemeMode, systemScheme: string | null | undefined): AppTheme {
  const mode: ThemeMode = preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;
  return {
    mode,
    isDark: mode === 'dark',
    colors: mode === 'dark' ? DARK_COLORS : LIGHT_COLORS,
  };
}

export function useSystemThemeFallback(): AppTheme {
  const system = useColorScheme();
  return resolveTheme('system', system);
}
