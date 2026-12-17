import { useWindowDimensions } from 'react-native';
import { BreakpointTier, resolveBreakpointTier } from './responsiveBreakpoints';

export type { BreakpointTier };
export { resolveBreakpointTier };

export interface ResponsiveLayoutInfo {
  width: number;
  height: number;
  tier: BreakpointTier;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isTabletOrDesktop: boolean;
  horizontalPadding: number;
}

export function useResponsiveLayout(): ResponsiveLayoutInfo {
  const { width, height } = useWindowDimensions();
  const tier = resolveBreakpointTier(width);
  const isMobile = tier === 'mobile';
  const isTablet = tier === 'tablet';
  const isDesktop = tier === 'desktop';

  return {
    width,
    height,
    tier,
    isMobile,
    isTablet,
    isDesktop,
    isTabletOrDesktop: !isMobile,
    horizontalPadding: isDesktop ? 32 : isTablet ? 24 : width < 360 ? 16 : 20,
  };
}
