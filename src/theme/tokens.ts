export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  elevatedSurface: string;
  executiveSurface: string;
  sidebarBg: string;
  sidebarSurface: string;
  sidebarText: string;
  sidebarMuted: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderSubtle: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  error: string;
  errorSoft: string;
  info: string;
  infoSoft: string;
  purple: string;
  purpleSoft: string;
  tabBarBg: string;
  overlay: string;
  white: string;
}

export const LIGHT_COLORS: ThemeColors = {
  background: '#F6F7FB',
  surface: '#FFFFFF',
  elevatedSurface: '#F0F2F7',
  executiveSurface: '#101828',
  sidebarBg: '#101828',
  sidebarSurface: '#1D2939',
  sidebarText: '#F9FAFB',
  sidebarMuted: '#98A2B3',
  primary: '#5046E5',
  primaryDark: '#4038C9',
  primarySoft: '#EEEDFF',
  text: '#101828',
  textSecondary: '#475467',
  textMuted: '#667085',
  border: '#E4E7EC',
  borderSubtle: '#F2F4F7',
  success: '#079669',
  successSoft: '#E8F7EF',
  warning: '#D97706',
  warningSoft: '#FFF4DF',
  error: '#DC3545',
  errorSoft: '#FDECEF',
  info: '#5046E5',
  infoSoft: '#EEEDFF',
  purple: '#6941C6',
  purpleSoft: '#F4F3FF',
  tabBarBg: '#FFFFFF',
  overlay: 'rgba(16, 24, 40, 0.5)',
  white: '#FFFFFF',
};

export const DARK_COLORS: ThemeColors = {
  background: '#090F1C',
  surface: '#111927',
  elevatedSurface: '#1A2435',
  executiveSurface: '#111927',
  sidebarBg: '#090F1C',
  sidebarSurface: '#1A2435',
  sidebarText: '#F3F5F9',
  sidebarMuted: '#96A2B5',
  primary: '#8B83FF',
  primaryDark: '#736AE8',
  primarySoft: '#272447',
  text: '#F3F5F9',
  textSecondary: '#B8C2D2',
  textMuted: '#96A2B5',
  border: '#293548',
  borderSubtle: '#1A2435',
  success: '#34D399',
  successSoft: '#064E3B',
  warning: '#FBBF24',
  warningSoft: '#451A03',
  error: '#FB7185',
  errorSoft: '#4C0519',
  info: '#8B83FF',
  infoSoft: '#272447',
  purple: '#A78BFA',
  purpleSoft: '#2E1065',
  tabBarBg: '#111927',
  overlay: 'rgba(2, 6, 23, 0.75)',
  white: '#FFFFFF',
};

export const SPACING = {
  xxs: 4,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  screen: 20,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const RADII = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 14,
  xl: 16,
  full: 9999,
} as const;

export const ICON_SIZES = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 22,
  xl: 24,
} as const;

export const TYPOGRAPHY = {
  displayHeading: { fontSize: 30, fontWeight: '700' as const, lineHeight: 36, letterSpacing: -0.6 },
  pageTitle: { fontSize: 26, fontWeight: '700' as const, lineHeight: 32, letterSpacing: -0.5 },
  h1: { fontSize: 26, fontWeight: '700' as const, lineHeight: 32, letterSpacing: -0.5 },
  screenTitle: { fontSize: 24, fontWeight: '700' as const, lineHeight: 30, letterSpacing: -0.4 },
  h2: { fontSize: 22, fontWeight: '600' as const, lineHeight: 28, letterSpacing: -0.3 },
  sectionHeading: { fontSize: 18, fontWeight: '600' as const, lineHeight: 24, letterSpacing: -0.2 },
  h3: { fontSize: 17, fontWeight: '600' as const, lineHeight: 23, letterSpacing: -0.2 },
  cardHeading: { fontSize: 15, fontWeight: '600' as const, lineHeight: 21, letterSpacing: -0.1 },
  subtitle: { fontSize: 15, fontWeight: '600' as const, lineHeight: 21, letterSpacing: -0.1 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  bodyMedium: { fontSize: 14, fontWeight: '500' as const, lineHeight: 20 },
  caption: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  captionMedium: { fontSize: 13, fontWeight: '500' as const, lineHeight: 18 },
  micro: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16 },
  kpiValue: { fontSize: 30, fontWeight: '700' as const, lineHeight: 36, letterSpacing: -0.6 },
  button: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
} as const;
