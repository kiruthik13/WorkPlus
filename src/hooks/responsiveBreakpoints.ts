export type BreakpointTier = 'mobile' | 'tablet' | 'desktop';

export function resolveBreakpointTier(width: number): BreakpointTier {
  if (width >= 1024) return 'desktop';
  if (width >= 600) return 'tablet';
  return 'mobile';
}
