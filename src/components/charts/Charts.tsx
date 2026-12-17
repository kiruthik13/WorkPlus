import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect, Line } from 'react-native-svg';
import { useTheme } from '@/hooks/useTheme';
import { SPACING, TYPOGRAPHY } from '@/theme/tokens';

export function DonutGauge({
  percentage,
  size = 76,
  strokeWidth = 7,
  color,
  label,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
}) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.borderSubtle}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color ?? colors.primary}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.donutCenter}>
          <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, fontVariant: ['tabular-nums'] }]}>{clamped}%</Text>
          {label ? <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>{label}</Text> : null}
        </View>
      </View>
    </View>
  );
}

export function TrendSparklineChart({
  data,
  labels,
  height = 128,
  color,
}: {
  data: number[];
  labels: string[];
  height?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  const width = 300;
  const padX = 12;
  const padY = 14;
  const maxVal = Math.max(...data, 1);
  const minVal = Math.min(...data, 0);
  const range = Math.max(1, maxVal - minVal);

  const points = data.map((val, i) => {
    const x = padX + (i / Math.max(1, data.length - 1)) * (width - padX * 2);
    const y = height - padY - ((val - minVal) / range) * (height - padY * 2);
    return { x, y, val };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height - padY} L ${points[0].x.toFixed(1)} ${height - padY} Z`
      : '';

  const stroke = color ?? colors.primary;

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke={colors.border} strokeWidth={1} />
        <Line x1={padX} y1={height / 2} x2={width - padX} y2={height / 2} stroke={colors.borderSubtle} strokeDasharray="3 4" strokeWidth={1} />
        {areaPath ? <Path d={areaPath} fill={stroke} fillOpacity={0.08} /> : null}
        {linePath ? <Path d={linePath} stroke={stroke} strokeWidth={2.25} fill="none" strokeLinecap="round" /> : null}
        {points.map((p, idx) => (
          <Circle key={idx} cx={p.x} cy={p.y} r={3} fill={colors.surface} stroke={stroke} strokeWidth={2} />
        ))}
      </Svg>
      <View style={styles.axisLabels}>
        {labels.map((lbl, idx) => (
          <Text key={idx} style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>
            {lbl}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function BarComparisonChart({
  items,
  maxValue,
}: {
  items: { label: string; value: number; color?: string; suffix?: string }[];
  maxValue?: number;
}) {
  const { colors } = useTheme();
  const max = maxValue ?? Math.max(...items.map((i) => i.value), 1);

  return (
    <View style={{ gap: SPACING.md }}>
      {items.map((item, idx) => {
        const pct = Math.max(0, Math.min(100, (item.value / max) * 100));
        return (
          <View key={idx} style={{ gap: 6 }}>
            <View style={styles.barHeader}>
              <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                {item.label}
              </Text>
              <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
                {item.value}
                {item.suffix ?? ''}
              </Text>
            </View>
            <Svg width="100%" height={6}>
              <Rect x={0} y={0} width="100%" height={6} rx={3} fill={colors.borderSubtle} />
              <Rect x={0} y={0} width={`${pct}%`} height={6} rx={3} fill={item.color ?? colors.primary} />
            </Svg>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  donutCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  axisLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginTop: 6,
  },
  barHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
});
