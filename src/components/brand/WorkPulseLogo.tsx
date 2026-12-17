import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { TYPOGRAPHY } from '@/theme/tokens';

/**
 * WorkPulse geometric precision mark: dual momentum chevrons + workflow bar.
 */
export function WorkPulseLogo({
  size = 28,
  showWordmark = true,
  textColor = '#FFFFFF',
  accentColor = '#5046E5',
}: {
  size?: number;
  showWordmark?: boolean;
  textColor?: string;
  accentColor?: string;
}) {
  return (
    <View style={styles.wrap}>
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Rect x={0} y={0} width={32} height={32} rx={9} fill={accentColor} />
        <Path
          d="M8 10.5L13.5 16L8 21.5"
          stroke="#FFFFFF"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Path
          d="M15.5 10.5L21 16L15.5 21.5"
          stroke="rgba(255,255,255,0.65)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Rect x={22.5} y={14.5} width={4} height={3} rx={1.5} fill="#FFFFFF" />
      </Svg>
      {showWordmark ? (
        <Text style={[TYPOGRAPHY.sectionHeading, { color: textColor, letterSpacing: -0.4 }]}>
          WorkPulse
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
