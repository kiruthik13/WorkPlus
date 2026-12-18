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
  accent: string;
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
  background: '#FAFAF9',
  surface: '#FFFFFF',
  elevatedSurface: '#F5F4F2',
  executiveSurface: '#201E1C',
  sidebarBg: '#FFFFFF',
  sidebarSurface: '#F7F6F4',
  sidebarText: '#191817',
  sidebarMuted: '#605E5B',
  accent: '#FF5C00',
  primary: '#C34400',
  primaryDark: '#B73C00',
  primarySoft: '#FFF0E6',
  text: '#181716',
  textSecondary: '#484642',
  textMuted: '#6B6965',
  border: '#E6E4E1',
  borderSubtle: '#EFEDEA',
  success: '#177053',
  successSoft: '#EAF7F1',
  warning: '#995300',
  warningSoft: '#FFF3DE',
  error: '#C2312F',
  errorSoft: '#FFECEA',
  info: '#365C91',
  infoSoft: '#EDF3FB',
  purple: '#735096',
  purpleSoft: '#F5EFFB',
  tabBarBg: '#FFFFFF',
  overlay: 'rgba(16, 24, 40, 0.5)',
  white: '#FFFFFF',
};

export const DARK_COLORS: ThemeColors = {
  background: '#121110',
  surface: '#1D1C1B',
  elevatedSurface: '#282624',
  executiveSurface: '#24211E',
  sidebarBg: '#191817',
  sidebarSurface: '#2C2926',
  sidebarText: '#FFFAF6',
  sidebarMuted: '#BFB9B4',
  accent: '#FF802D',
  primary: '#FF914D',
  primaryDark: '#D84600',
  primarySoft: '#402719',
  text: '#FFFAF6',
  textSecondary: '#D2CECA',
  textMuted: '#B4ACA7',
  border: '#393532',
  borderSubtle: '#302D2A',
  success: '#77DFBE',
  successSoft: '#14352B',
  warning: '#FFD18B',
  warningSoft: '#432F1F',
  error: '#FF8F89',
  errorSoft: '#482420',
  info: '#93C3FF',
  infoSoft: '#1B314B',
  purple: '#D3AFF8',
  purpleSoft: '#342341',
  tabBarBg: '#1D1C1B',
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
  lg: 16,
  xl: 20,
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
  displayHeading: { fontSize: 32, fontWeight: '700' as const, lineHeight: 36, letterSpacing: -0.9 },
  pageTitle: { fontSize: 30, fontWeight: '700' as const, lineHeight: 36, letterSpacing: -1 },
  h1: { fontSize: 26, fontWeight: '700' as const, lineHeight: 32, letterSpacing: -0.5 },
  screenTitle: { fontSize: 24, fontWeight: '700' as const, lineHeight: 30, letterSpacing: -0.4 },
  h2: { fontSize: 22, fontWeight: '600' as const, lineHeight: 28, letterSpacing: -0.3 },
  sectionHeading: { fontSize: 18, fontWeight: '700' as const, lineHeight: 24, letterSpacing: -0.45 },
  h3: { fontSize: 17, fontWeight: '600' as const, lineHeight: 23, letterSpacing: -0.2 },
  cardHeading: { fontSize: 15, fontWeight: '600' as const, lineHeight: 21, letterSpacing: -0.1 },
  subtitle: { fontSize: 15, fontWeight: '600' as const, lineHeight: 21, letterSpacing: -0.1 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  bodyMedium: { fontSize: 14, fontWeight: '500' as const, lineHeight: 20 },
  caption: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  captionMedium: { fontSize: 13, fontWeight: '500' as const, lineHeight: 18 },
  micro: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16 },
  kpiValue: { fontSize: 30, fontWeight: '700' as const, lineHeight: 36, letterSpacing: -0.9 },
  button: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
} as const;
