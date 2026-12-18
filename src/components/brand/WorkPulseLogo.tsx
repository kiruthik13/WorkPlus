import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import { TYPOGRAPHY } from '@/theme/tokens';

/** Folded ribbon mark shared by the app shell and welcome screens. */
export function WorkPulseLogo({
  gradientId,
  size = 28,
  showWordmark = true,
  textColor = '#FFFFFF',
  accentColor = '#FF5C00',
}: {
  gradientId?: string;
  size?: number;
  showWordmark?: boolean;
  textColor?: string;
  accentColor?: string;
}) {
  const generatedId = React.useId();
  const id = gradientId ?? 'fold' + generatedId.replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={styles.wrap}>
      <Svg width={size * 1.35} height={size} viewBox="0 0 52 36">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="90%" y2="95%">
            <Stop offset="0" stopColor="#FFB344" />
            <Stop offset="0.58" stopColor={accentColor} />
            <Stop offset="1" stopColor="#DA3600" />
          </LinearGradient>
        </Defs>
        <Path fill="#E94100" d="M1 10H12L21 34H10Z M21 6H31L40 34H29Z" />
        <Path fill={'url(#' + id + ')'} d="M10 34L20 6H31L21 34Z M29 34L40 2H51L40 34Z" />
        <Path fill="#FF9030" d="M1 10H12L15 18L10 32Z" />
      </Svg>
      {showWordmark ? (
        <Text style={[TYPOGRAPHY.sectionHeading, { color: textColor, letterSpacing: -0.8, fontSize: 21, fontWeight: '800' }]}>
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
    gap: 6,
  },
});
