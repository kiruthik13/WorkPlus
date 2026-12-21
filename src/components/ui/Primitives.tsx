import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, LinearTransition, useReducedMotion, useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  PressableProps,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { useAppStore } from '@/stores/useAppStore';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';
import { Employee, EmployeeAvailability, TaskPriority, TaskStatus } from '@/types/domain';
import { AVAILABILITY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '@/constants/labels';

export function ScreenContainer({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  contentStyle,
  edges = ['top'],
}: {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}) {
  const { colors } = useTheme();
  const { horizontalPadding, isDesktop } = useResponsiveLayout();
  const [internalRefreshing, setInternalRefreshing] = useState(false);
  const maxWidthStyle =
    Platform.OS === 'web' && isDesktop
      ? { maxWidth: 1200 }
      : isDesktop
        ? { maxWidth: 1400 }
        : { maxWidth: 960 };

  const handleRefresh = onRefresh
    ? onRefresh
    : async () => {
        if (!isBackendApiEnabled()) return;
        setInternalRefreshing(true);
        try {
          await useAppStore.getState().hydrateFromBackend();
        } catch {
          useAppStore.setState({ persistenceWarning: 'Refresh failed. Last loaded data is still shown.' });
        } finally {
          setInternalRefreshing(false);
        }
      };

  const isRefreshing = onRefresh ? refreshing : internalRefreshing;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={edges}>
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: horizontalPadding },
            contentStyle,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }>
          <View style={[styles.responsiveInner, maxWidthStyle]}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.responsiveInner, maxWidthStyle, { paddingHorizontal: horizontalPadding }, contentStyle]}>
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function MotionPressable({
  style, children, subtle = false, disabled, ...props
}: Omit<PressableProps, 'style' | 'children' | 'onPressIn' | 'onPressOut' | 'onHoverIn' | 'onHoverOut'> & {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  subtle?: boolean;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const animate = (target: number, duration: number) => {
    if (!reduced) scale.set(withTiming(target, { duration, easing: Easing.out(Easing.cubic) }));
  };
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      disabled={disabled}
      onPressIn={() => animate(subtle ? 0.987 : 0.954, 90)}
      onPressOut={() => animate(1, 175)}
      onHoverIn={() => { if (!disabled) animate(subtle ? 1.003 : 1.018, 150); }}
      onHoverOut={() => animate(1, 155)}
      style={[style, !disabled && motion]}>
      {children}
    </AnimatedPressable>
  );
}

export function OrangeFill({ radius = RADII.lg }: { radius?: number }) {
  const { isDark } = useTheme();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={isDark ? ['#FFB55D', '#FF883D', '#FF7224'] : ['#F25B0C', '#E94800', '#CD3700']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.9 }}
      style={[StyleSheet.absoluteFill, { borderRadius: radius, zIndex: -1 }]}
    />
  );
}

export function Card({
  children,
  style,
  onPress,
  elevated = false,
  noPadding = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  elevated?: boolean;
  noPadding?: boolean;
}) {
  const { colors } = useTheme();
  const baseStyle: ViewStyle = {
    backgroundColor: elevated ? colors.elevatedSurface : colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: RADII.xl,
    boxShadow: '0 2px 6px rgba(44, 29, 15, 0.035)',
    padding: noPadding ? 0 : SPACING.lg,
  };

  if (onPress) {
    return (
      <MotionPressable subtle onPress={onPress} style={[baseStyle, style]}>
        {children}
      </MotionPressable>
    );
  }

  return <View style={[baseStyle, style]}>{children}</View>;
}

export function DashboardSkeleton() {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(180)} accessible accessibilityLabel="Loading delivery insights"
      accessibilityState={{ busy: true }} style={{ marginBottom: SPACING.lg }}>
      <Card>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <View style={{ borderWidth: 9, borderColor: colors.primarySoft, width: 58, height: 58, borderRadius: 29 }} />
          <View style={{ flex: 1, gap: 10 }}>
            {(['42%', '95%', '72%'] as const).map(width => (
              <View key={width} style={{ backgroundColor: colors.elevatedSurface, borderRadius: 8, height: 12, width }} />
            ))}
          </View>
        </View>
      </Card>
    </Animated.View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ height: 1, backgroundColor: colors.borderSubtle }, style]} />;
}

export interface KpiItem {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'error';
  onPress?: () => void;
}

export function KpiGroup({ items }: { items: KpiItem[] }) {
  const { colors } = useTheme();
  const { isTabletOrDesktop } = useResponsiveLayout();
  const wide = isTabletOrDesktop && items.length === 4;
  const cellWidth = wide ? '25%' as const : '50%' as const;
  const toneColor = (tone?: KpiItem['tone']) => {
    switch (tone) {
      case 'primary':
        return colors.primary;
      case 'success':
        return colors.success;
      case 'warning':
        return colors.warning;
      case 'error':
        return colors.error;
      default:
        return colors.text;
    }
  };

  return (
    <Card noPadding style={styles.kpiGroupCard}>
      <View style={styles.kpiGroupGrid}>
        {items.map((item, idx) => {
          const isRightCol = wide ? idx > 0 : idx % 2 === 1;
          const isSecondRow = !wide && idx >= 2;
          const cellContent = (
            <View
              style={[
                styles.kpiCell,
                isRightCol && { borderLeftWidth: 1, borderLeftColor: colors.borderSubtle },
                isSecondRow && { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
              ]}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                {item.label}
              </Text>
              <Text
                style={[
                  TYPOGRAPHY.kpiValue,
                  { color: toneColor(item.tone), fontVariant: ['tabular-nums'], marginTop: 4 },
                ]}
                numberOfLines={1}>
                {item.value}
              </Text>
              {item.sub ? (
                <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginTop: 2 }]} numberOfLines={1}>
                  {item.sub}
                </Text>
              ) : null}
            </View>
          );

          if (item.onPress) {
            return (
              <Pressable key={idx} onPress={item.onPress} style={({ pressed }) => [{ width: cellWidth }, pressed && { opacity: 0.8 }]}>
                {cellContent}
              </Pressable>
            );
          }

          return (
            <View key={idx} style={{ width: cellWidth }}>
              {cellContent}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

export function ListRow({
  left,
  title,
  subtitle,
  right,
  onPress,
  showChevron = false,
  showDivider = false,
}: {
  left?: React.ReactNode;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  showDivider?: boolean;
}) {
  const { colors } = useTheme();
  const inner = (
    <View
      style={[
        styles.listRow,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
      ]}>
      {left}
      <View style={styles.flex}>
        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {showChevron ? <ChevronRight size={16} color={colors.textMuted} /> : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [pressed && { backgroundColor: colors.elevatedSurface }]}>
        {inner}
      </Pressable>
    );
  }
  return inner;
}

export function AttentionRow({
  code,
  title,
  subtitle,
  tone = 'warning',
  onPress,
  showDivider = true,
}: {
  code: string;
  title: string;
  subtitle: string;
  tone?: 'warning' | 'error' | 'info';
  onPress: () => void;
  showDivider?: boolean;
}) {
  const { colors } = useTheme();
  const dotColor = tone === 'error' ? colors.error : tone === 'warning' ? colors.warning : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.attentionRow,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
        pressed && { backgroundColor: colors.elevatedSurface },
      ]}>
      <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
      <View style={styles.flex}>
        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
          {code} • {subtitle}
        </Text>
      </View>
      <ChevronRight size={16} color={colors.textMuted} />
    </Pressable>
  );
}

export function ProjectProgressRow({
  name,
  meta,
  percentage,
  color,
  onPress,
  showDivider = true,
}: {
  name: string;
  meta: string;
  percentage: number;
  color?: string;
  onPress?: () => void;
  showDivider?: boolean;
}) {
  const { colors } = useTheme();
  const content = (
    <View
      style={[
        styles.progressRowWrap,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
      ]}>
      <View style={styles.rowBetween}>
        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text, flex: 1 }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
          {percentage}%
        </Text>
      </View>
      <ProgressBar value={percentage} color={color ?? colors.primary} height={5} />
      <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]} numberOfLines={1}>
        {meta}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.78 }]}>
        {content}
      </Pressable>
    );
  }
  return content;
}

export function EmployeeListRow({
  employee,
  subtitle,
  right,
  onPress,
  showDivider = true,
}: {
  employee: Employee;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  showDivider?: boolean;
}) {
  return (
    <ListRow
      left={<Avatar name={employee.name} color={employee.avatarColor} size={36} />}
      title={employee.name}
      subtitle={subtitle ?? employee.title}
      right={right ?? <AvailabilityBadge availability={employee.availability} />}
      onPress={onPress}
      showChevron={Boolean(onPress)}
      showDivider={showDivider}
    />
  );
}

export function ExpandableSection({
  title,
  subtitle,
  defaultExpanded = false,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <Card noPadding>
      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.expandHeader}>
        <View style={styles.flex}>
          <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>{title}</Text>
          {subtitle ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]}>{subtitle}</Text>
          ) : null}
        </View>
        {expanded ? <ChevronUp size={18} color={colors.textSecondary} /> : <ChevronDown size={18} color={colors.textSecondary} />}
      </Pressable>
      {expanded ? (
        <View style={[styles.expandBody, { borderTopColor: colors.borderSubtle }]}>{children}</View>
      ) : null}
    </Card>
  );
}

export function BottomSheetModal({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { isDesktop } = useResponsiveLayout();
  const isWebDesktop = Platform.OS === 'web' && isDesktop;
  const reduced = useReducedMotion();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? 'none' : isWebDesktop ? 'fade' : 'slide'}
      onRequestClose={onClose}>
      <Pressable
        style={[
          styles.sheetOverlay,
          { backgroundColor: colors.overlay },
          isWebDesktop && { justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
        ]}
        onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheetContainer,
            { backgroundColor: colors.surface, borderColor: colors.border },
            isWebDesktop && {
              width: '100%',
              maxWidth: 520,
              borderRadius: RADII.xl,
              borderWidth: 1,
            },
          ]}>
          {!isWebDesktop ? <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} /> : null}
          <View style={styles.sheetHeader}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary }]}>Done</Text>
            </Pressable>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function Badge({
  label,
  tone = 'neutral',
  style,
}: {
  label: string;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info' | 'purple';
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const map = {
    neutral: { bg: colors.elevatedSurface, fg: colors.textSecondary },
    primary: { bg: colors.primarySoft, fg: colors.primary },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    error: { bg: colors.errorSoft, fg: colors.error },
    info: { bg: colors.infoSoft, fg: colors.info },
    purple: { bg: colors.purpleSoft, fg: colors.purple },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: map.bg }, style]}>
      <Text style={[TYPOGRAPHY.micro, { color: map.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const toneMap: Record<TaskStatus, Parameters<typeof Badge>[0]['tone']> = {
    draft: 'neutral',
    todo: 'info',
    in_progress: 'primary',
    blocked: 'error',
    in_review: 'purple',
    rework_required: 'warning',
    completed: 'success',
    cancelled: 'neutral',
  };
  return <Badge label={STATUS_LABELS[status]} tone={toneMap[status]} />;
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const toneMap: Record<TaskPriority, Parameters<typeof Badge>[0]['tone']> = {
    low: 'neutral',
    medium: 'info',
    high: 'warning',
    critical: 'error',
  };
  return <Badge label={PRIORITY_LABELS[priority]} tone={toneMap[priority]} />;
}

export function AvailabilityBadge({ availability }: { availability: EmployeeAvailability }) {
  const toneMap: Record<EmployeeAvailability, Parameters<typeof Badge>[0]['tone']> = {
    available: 'success',
    busy: 'primary',
    in_meeting: 'info',
    on_leave: 'warning',
    overallocated: 'error',
  };
  return <Badge label={AVAILABILITY_LABELS[availability]} tone={toneMap[availability]} />;
}

export function Avatar({
  name,
  color,
  size = 36,
}: {
  name: string;
  color: string;
  size?: number;
}) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: Math.max(11, Math.round(size * 0.36)) }}>
        {initials || '?'}
      </Text>
    </View>
  );
}

export function ProgressBar({
  value,
  color,
  height = 5,
}: {
  value: number;
  color?: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <View style={[styles.progressTrack, { height, backgroundColor: colors.borderSubtle }]}>
      <Animated.View
        layout={LinearTransition.duration(240)}
        style={[
          styles.progressFill,
          {
            width: `${clamped}%`,
            height,
            backgroundColor: color ?? colors.primary,
          },
        ]}
      />
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (val: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmentedWrap, { backgroundColor: colors.elevatedSurface, borderColor: colors.border }]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(opt.value)}
            style={[
              styles.segmentedItem,
              active && { backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1 },
            ]}>
            <Text
              style={[
                TYPOGRAPHY.captionMedium,
                { color: active ? colors.primary : colors.textSecondary, fontWeight: active ? '600' : '500' },
              ]}
              numberOfLines={1}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'tertiary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDark } = useTheme();
  const bg =
    variant === 'primary'
      ? (isDark ? colors.accent : '#D94300')
      : variant === 'danger'
        ? colors.error
        : variant === 'secondary'
          ? colors.surface
          : 'transparent';
  const fg = variant === 'primary' || variant === 'danger'
    ? (isDark ? colors.background : colors.white)
    : variant === 'secondary' ? colors.text : colors.primary;

  return (
    <MotionPressable
      onPress={onPress}
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      style={[
        styles.button,
        {
          backgroundColor: bg,
          borderColor: variant === 'secondary' ? colors.border : 'transparent',
          borderWidth: variant === 'secondary' ? 1 : 0,
          zIndex: 0,
          opacity: disabled ? 0.5 : 1,
          boxShadow: variant === 'primary' && !disabled ? '0 4px 10px rgba(202, 69, 0, 0.17)' : undefined,
        },
        style,
      ]}>
      {variant === 'primary' && <OrangeFill radius={RADII.md} />}
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon}
          <Text style={[TYPOGRAPHY.button, { color: fg }]}>{title}</Text>
        </View>
      )}
    </MotionPressable>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flex}>
        <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]}>{subtitle}</Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary, fontWeight: '600' }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card style={styles.emptyCard}>
      <View style={[styles.emptyIconWrap, { backgroundColor: colors.primarySoft }]}>{icon}</View>
      <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, textAlign: 'center', marginTop: SPACING.md }]}>
        {title}
      </Text>
      <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, textAlign: 'center', marginTop: SPACING.xs }]}>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <PrimaryButton title={actionLabel} onPress={onAction} style={{ marginTop: SPACING.lg }} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.huge,
  },
  responsiveInner: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
  kpiGroupCard: {
    overflow: 'hidden',
  },
  kpiGroupGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  kpiCell: {
    padding: SPACING.lg,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    minHeight: 52,
  },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    minHeight: 52,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  progressRowWrap: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  expandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  expandBody: {
    borderTopWidth: 1,
    padding: SPACING.lg,
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    paddingHorizontal: SPACING.screen,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxxl,
    maxHeight: '80%',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.full,
    alignSelf: 'flex-start',
  },
  progressTrack: {
    width: '100%',
    borderRadius: RADII.full,
    overflow: 'hidden',
  },
  progressFill: {
    borderRadius: RADII.full,
  },
  segmentedWrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: RADII.md,
    borderWidth: 1,
    gap: 4,
  },
  segmentedItem: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
  },
  button: {
    minHeight: 46,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xxxl,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
