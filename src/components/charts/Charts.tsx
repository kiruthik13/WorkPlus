import Animated, { FadeInDown, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { LinearGradient as SurfaceGradient } from 'expo-linear-gradient';
import { ChevronDown } from 'lucide-react-native';
import { completionTrend, getCountableTasks } from '@/features/analytics/analyticsEngine';
import { Task } from '@/types/domain';
import { Card } from '@/components/ui/Primitives';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Circle, Path, Rect, Line } from 'react-native-svg';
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

const ranges = [
  { label: '7 days', period: 'daily' },
  { label: '6 weeks', period: 'weekly' },
  { label: '6 months', period: 'monthly' },
] as const;

export function DeliveryOverview({ tasks, compact = false }: { tasks: Task[]; compact?: boolean }) {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const [range, setRange] = React.useState(0);
  const [open, setOpen] = React.useState(false);
  const { period, label } = ranges[range];
  const trend = React.useMemo(() => completionTrend(tasks, period), [tasks, period]);
  const counts = React.useMemo(() => {
    const work = getCountableTasks(tasks);
    return { total: work.length, done: work.filter(t => t.status === 'completed').length };
  }, [tasks]);
  return (
    <Card style={{ flexGrow: 1, padding: compact ? 16 : 22, overflow: 'hidden' }}>
      <SurfaceGradient pointerEvents="none" colors={isDark ? ['#37271F', colors.surface, colors.surface] : ['#FFF0E3', colors.surface, colors.surface]}
        start={{ x: 0, y: 0 }} end={{ x: 0.78, y: 0.64 }} style={StyleSheet.absoluteFill} />
      <View style={styles.barHeader}>
        <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>Delivery pulse</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
          style={[styles.barHeader, { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 38 }]}>
          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>{label}</Text>
          <ChevronDown size={15} color={colors.text} />
        </Pressable>
      </View>
      {open && <Animated.View entering={reduced ? undefined : FadeInDown.duration(155)} style={{ flexDirection: 'row', marginVertical: 6 }}>
        {ranges.map((option, i) => (
          <Pressable key={option.period} accessibilityRole="button" accessibilityState={{ selected: i === range }}
            onPress={() => { setRange(i); setOpen(false); }}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 12, backgroundColor: i === range ? colors.primarySoft : colors.surface, borderRadius: 10 }}>
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>{option.label}</Text>
          </Pressable>
        ))}
      </Animated.View>}
      <Text style={{ color: colors.text, fontSize: compact ? 38 : 48, fontWeight: '800', letterSpacing: -1.8, marginTop: 4 }}>
        {counts.total ? Math.round(1000 * counts.done / counts.total) / 10 + '%' : '0%'}
      </Text>
      <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>{counts.done} of {counts.total} tasks completed overall</Text>
      <TrendSparklineChart key={period} {...trend} height={compact ? 95 : 132} />
    </Card>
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
  const reduced = useReducedMotion();
  const [selected, select] = React.useState<number | null>(null);
  const [width, measure] = React.useState(300);
  const id = 'trend' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const stroke = color ?? colors.accent;
  if (!data.some((value) => value > 0)) return (
    <View style={{ minHeight: height, justifyContent: 'center', gap: 6 }}>
      <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>No recorded completions</Text>
      <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>Tasks closed in this period appear here once they have a completion date.</Text>
    </View>
  );
  const index = Math.min(selected ?? data.length - 1, data.length - 1);
  const peak = Math.max(1, ...data);
  const base = height - 10;
  const points = data.map((n, i) => ({
    x: (i + 0.5) * width / data.length,
    y: base - n / peak * (height - 24),
  }));
  const path = points.map(({ x, y }, i) => {
    if (!i) return `M ${x} ${y}`;
    const prev = points[i - 1];
    const mid = (prev.x + x) / 2;
    return `C ${mid} ${prev.y} ${mid} ${y} ${x} ${y}`;
  }).join(' ');
  const active = points[index];
  const delta = data[index] - data[index - 1];
  return (
    <View onLayout={(event) => measure(event.nativeEvent.layout.width)}>
      <View style={[styles.barHeader, { marginTop: 14, flexWrap: 'wrap' }]}>
        <Text accessibilityLiveRegion="polite" style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]}>
          {labels[index]} / {data[index]} closed
        </Text>
        {index > 0 && <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]}>
          {delta > 0 ? '+' : ''}{delta} vs previous
        </Text>}
      </View>
      <View>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height }} entering={reduced ? undefined : ZoomIn.duration(330).withInitialValues({ transform: [{ scale: 0.96 }] })}>
        <Svg width="100%" height={height} pointerEvents="none">
          <Defs>
            <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={stroke} stopOpacity={0.38} />
              <Stop offset="100%" stopColor={stroke} stopOpacity={0.01} />
            </LinearGradient>
          </Defs>
          {[14, height / 2, base].map(y => <Line key={y} x1={0} x2={width} y1={y} y2={y} stroke={colors.border} strokeDasharray="3 5" />)}
          <Path d={`${path} L ${points[points.length - 1].x} ${base} L ${points[0].x} ${base} Z`} fill={`url(#${id})`} />
          <Path d={path} fill="none" stroke={stroke} strokeWidth={3.2} strokeLinejoin="round" />
          <Line x1={active.x} x2={active.x} y1={active.y} y2={base} stroke={stroke} strokeDasharray="3 3" />
          <Circle cx={active.x} cy={active.y} r={11} fill={stroke} opacity={0.17} />
          {points.map(({ x, y }, i) => <Circle key={i} cx={x} cy={y} r={index === i ? 6 : 0} fill={stroke} stroke={colors.surface} strokeWidth={2} />)}
        </Svg>
        </Animated.View>
        <View style={{ flexDirection: 'row' }}>
          {labels.map((label, i) => (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${label}, ${data[i]} closed`}
              accessibilityState={{ selected: i === index }} onPress={() => select(i)} onHoverIn={() => select(i)}
              style={{ flex: 1, minHeight: height + 28, justifyContent: 'flex-end' }}>
              <Text style={[TYPOGRAPHY.micro, { textAlign: 'center', paddingVertical: 6, borderRadius: 8,
                backgroundColor: i === index ? colors.primarySoft : 'transparent',
                color: i === index ? colors.primary : colors.textSecondary }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

export function BarComparisonChart({
  totalTasks,
  items,
  maxValue,
}: {
  items: { label: string; value: number; color?: string; suffix?: string }[];
  totalTasks?: number;
  maxValue?: number;
}) {
  const { colors } = useTheme();
  const hours = Math.max(1, ...items.filter(i => i.suffix === 'h').map(i => i.value));

  return (
    <View style={{ gap: SPACING.md }}>
      {items.map((item, idx) => {
        const max = maxValue ?? (item.suffix === '%' ? 100 : item.suffix === 'h' ? hours : Math.max(1, totalTasks ?? item.value));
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
