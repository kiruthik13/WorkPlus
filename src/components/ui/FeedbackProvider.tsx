import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { Card, PrimaryButton } from '@/components/ui/Primitives';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  type?: ToastType;
  title: string;
  message?: string;
  durationMs?: number;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

interface ToastItem extends Required<Pick<ToastOptions, 'type' | 'title'>> {
  id: string;
  message?: string;
}

interface FeedbackContextValue {
  showToast: (options: ToastOptions) => void;
  showConfirm: (options: ConfirmOptions) => void;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const { isTabletOrDesktop } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (options: ToastOptions) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const type: ToastType = options.type ?? 'info';
      const duration = options.durationMs ?? (type === 'error' ? 4500 : 3400);

      setToasts((prev) => [{ id, type, title: options.title, message: options.message }, ...prev].slice(0, 3));

      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  const showConfirm = useCallback((options: ConfirmOptions) => {
    setConfirmLoading(false);
    setConfirmState(options);
  }, []);

  const getToneColors = (type: ToastType) => {
    switch (type) {
      case 'success':
        return { fg: colors.success, bg: colors.successSoft, Icon: CheckCircle2 };
      case 'error':
        return { fg: colors.error, bg: colors.errorSoft, Icon: XCircle };
      case 'warning':
        return { fg: colors.warning, bg: colors.warningSoft, Icon: AlertTriangle };
      default:
        return { fg: colors.primary, bg: colors.primarySoft, Icon: Info };
    }
  };

  return (
    <FeedbackContext.Provider value={{ showToast, showConfirm }}>
      {children}

      {/* Floating Toast Stack */}
      {toasts.length > 0 ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.toastViewport,
            {
              top: insets.top + (isTabletOrDesktop ? 20 : 12),
              left: isTabletOrDesktop ? undefined : SPACING.lg,
              right: isTabletOrDesktop ? 24 : SPACING.lg,
              width: isTabletOrDesktop ? 390 : undefined,
            },
          ]}>
          {toasts.map((toast) => {
            const { fg, bg, Icon } = getToneColors(toast.type);
            return (
              <Animated.View
                key={toast.id}
                entering={FadeInUp.duration(180)}
                exiting={FadeOutUp.duration(160)}
                style={[
                  styles.toastCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderLeftColor: fg,
                    shadowColor: '#000',
                  },
                ]}>
                <View style={[styles.toastIconBox, { backgroundColor: bg }]}>
                  <Icon size={ICON_SIZES.md} color={fg} />
                </View>
                <View style={styles.toastBody}>
                  <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]} numberOfLines={1}>
                    {toast.title}
                  </Text>
                  {toast.message ? (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={3}>
                      {toast.message}
                    </Text>
                  ) : null}
                </View>
                <Pressable onPress={() => dismissToast(toast.id)} hitSlop={10} style={styles.closeBtn}>
                  <X size={16} color={colors.textMuted} />
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      ) : null}

      {/* Premium Confirmation Dialog */}
      <Modal
        visible={Boolean(confirmState)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!confirmLoading) setConfirmState(null);
        }}>
        <View style={[styles.dialogOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.dialogCard}>
            <View style={styles.dialogHeader}>
              <View
                style={[
                  styles.dialogIconBox,
                  { backgroundColor: confirmState?.destructive ? colors.errorSoft : colors.primarySoft },
                ]}>
                <AlertTriangle
                  size={ICON_SIZES.md}
                  color={confirmState?.destructive ? colors.error : colors.primary}
                />
              </View>
              <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, flex: 1 }]}>
                {confirmState?.title}
              </Text>
            </View>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: SPACING.sm }]}>
              {confirmState?.message}
            </Text>
            <View style={styles.dialogActions}>
              <PrimaryButton
                title={confirmState?.cancelLabel ?? 'Cancel'}
                variant="secondary"
                disabled={confirmLoading}
                onPress={() => setConfirmState(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title={confirmState?.confirmLabel ?? 'Confirm'}
                variant={confirmState?.destructive ? 'danger' : 'primary'}
                loading={confirmLoading}
                onPress={async () => {
                  if (!confirmState) return;
                  setConfirmLoading(true);
                  try {
                    await confirmState.onConfirm();
                  } finally {
                    setConfirmLoading(false);
                    setConfirmState(null);
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useFeedback must be used within a FeedbackProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  toastViewport: {
    position: 'absolute',
    zIndex: 9999,
    gap: SPACING.sm,
  },
  toastCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderLeftWidth: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
  },
  toastIconBox: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastBody: {
    flex: 1,
    paddingTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
  dialogOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.screen,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  dialogIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xl,
  },
});
