import { WorkPulseLogo } from '@/components/brand/WorkPulseLogo';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, UserCheck } from 'lucide-react-native';
import {
  Badge,
  BottomSheetModal,
  Card,
  ListRow,
  PrimaryButton,
  ScreenContainer,
} from '@/components/ui/Primitives';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useTheme } from '@/hooks/useTheme';
import { useAppStore } from '@/stores/useAppStore';
import { DEMO_ACCOUNT_PRESETS } from '@/mock/organization';
import { ROLE_SHORT_LABELS } from '@/constants/labels';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';
import { getHomeRouteForRole } from '../_layout';
import { NetworkSimulatorSheet } from '@/components/network/NetworkSimulatorSheet';
import { NetworkStatusIndicator } from '@/components/network/NetworkStatusIndicator';
import { useNetworkAccess } from '@/features/network/NetworkAccessProvider';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { loginWithBackendApi } from '@/services/api/authApi';

const loginSchema = z.object({
  email: z.string().email('Enter a valid work email'),
  password: z.string().min(4, 'Password must be at least 4 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const { colors } = useTheme();
  const { isDesktop } = useResponsiveLayout();
  const isWebDesktop = Platform.OS === 'web' && isDesktop;
  const loginWithCredentials = useAppStore((s) => s.loginWithCredentials);
  const loginWithDemoAccount = useAppStore((s) => s.loginWithDemoAccount);
  const setBackendAuthenticatedActor = useAppStore((s) => s.setBackendAuthenticatedActor);
  const backendMode = isBackendApiEnabled();

  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [demoSheetVisible, setDemoSheetVisible] = useState(false);
  const [networkSimVisible, setNetworkSimVisible] = useState(false);
  const { isSimulatorEnabled } = useNetworkAccess();
  const [forgotModalVisible, setForgotModalVisible] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: backendMode
      ? { email: '', password: '' }
      : { email: 'elena.rostova@workpulse.io', password: 'demo123' },
  });

  const onSubmit = async (data: LoginFormValues) => {
    setAuthError(null);
    if (backendMode) {
      setSubmitting(true);
      try {
        const actor = await loginWithBackendApi(data.email, data.password);
        setBackendAuthenticatedActor(actor, rememberMe);
        router.replace(getHomeRouteForRole(actor.role) as never);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = loginWithCredentials(data.email, data.password, rememberMe);
    if (!res.ok || !res.data) {
      setAuthError(res.error ?? 'Authentication failed.');
      return;
    }
    router.replace(getHomeRouteForRole(res.data.role) as never);
  };

  const handleQuickDemo = (employeeId: string) => {
    setAuthError(null);
    setDemoSheetVisible(false);
    const res = loginWithDemoAccount(employeeId, rememberMe);
    if (!res.ok || !res.data) {
      setAuthError(res.error ?? 'Unable to switch demo account.');
      return;
    }
    router.replace(getHomeRouteForRole(res.data.role) as never);
  };

  return (
    <ScreenContainer contentStyle={styles.scrollContent}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.authWrap, isWebDesktop ? styles.webAuthWrap : undefined]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[
              styles.backBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            hitSlop={10}>
            <ArrowLeft size={ICON_SIZES.md} color={colors.text} />
          </Pressable>
          <NetworkStatusIndicator onPress={isSimulatorEnabled ? () => setNetworkSimVisible(true) : undefined} />
        </View>

        <View style={styles.brandBlock}>
          <WorkPulseLogo size={24} textColor={colors.text} accentColor={colors.accent} />
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.text, marginTop: SPACING.md }]}>Sign In</Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 4 }]}>
            Sign in with your company credentials to continue.
          </Text>
        </View>

        <Card style={{ marginBottom: SPACING.lg }}>
          {authError ? (
            <View style={[styles.errorBox, { backgroundColor: colors.errorSoft }]}>
              <Text style={[TYPOGRAPHY.caption, { color: colors.error }]}>{authError}</Text>
            </View>
          ) : null}

          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>Work Email</Text>
          <Controller
            control={control}
            name="email"
            render={({ field: { value, onChange, onBlur } }) => (
              <View
                style={[
                  styles.inputWrap,
                  { borderColor: errors.email ? colors.error : colors.border, backgroundColor: colors.elevatedSurface },
                ]}>
                <Mail size={ICON_SIZES.sm} color={colors.textMuted} />
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="name@workpulse.io"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { color: colors.text }]}
                />
              </View>
            )}
          />
          {errors.email ? (
            <Text style={[TYPOGRAPHY.micro, { color: colors.error, marginTop: 4 }]}>{errors.email.message}</Text>
          ) : null}

          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginTop: SPACING.lg, marginBottom: 6 }]}>
            Password
          </Text>
          <Controller
            control={control}
            name="password"
            render={({ field: { value, onChange, onBlur } }) => (
              <View
                style={[
                  styles.inputWrap,
                  { borderColor: errors.password ? colors.error : colors.border, backgroundColor: colors.elevatedSurface },
                ]}>
                <Lock size={ICON_SIZES.sm} color={colors.textMuted} />
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  secureTextEntry={!showPassword}
                  placeholder="Enter password"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { color: colors.text }]}
                />
                <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10}>
                  {showPassword ? (
                    <EyeOff size={ICON_SIZES.md} color={colors.textSecondary} />
                  ) : (
                    <Eye size={ICON_SIZES.md} color={colors.textSecondary} />
                  )}
                </Pressable>
              </View>
            )}
          />
          {errors.password ? (
            <Text style={[TYPOGRAPHY.micro, { color: colors.error, marginTop: 4 }]}>{errors.password.message}</Text>
          ) : null}

          <View style={styles.optionsRow}>
            <Pressable
              style={styles.rememberRow}
              onPress={() => setRememberMe((v) => !v)}
              accessibilityRole="switch"
              accessibilityState={{ checked: rememberMe }}
              accessibilityLabel="Remember session"
              hitSlop={8}>
              <View
                style={[
                  styles.toggleTrack,
                  {
                    backgroundColor: rememberMe ? colors.primary : colors.border,
                    alignItems: rememberMe ? 'flex-end' : 'flex-start',
                  },
                ]}>
                <View style={[styles.toggleThumb, { backgroundColor: colors.white }]} />
              </View>
              <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]}>Remember session</Text>
            </Pressable>
            <Pressable
              onPress={() => setForgotModalVisible(true)}
              hitSlop={10}>
              <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary }]}>Forgot password?</Text>
            </Pressable>
          </View>

          <PrimaryButton
            title={submitting ? 'Signing In...' : 'Sign In'}
            onPress={handleSubmit(onSubmit)}
            disabled={submitting}
            style={{ marginTop: SPACING.xl }}
          />
        </Card>

        {!backendMode ? (
          <>
            {/* Compact Demo Access Trigger */}
            <Card noPadding>
              <ListRow
                left={
                  <View style={[styles.demoIcon, { backgroundColor: colors.primarySoft }]}>
                    <UserCheck size={ICON_SIZES.md} color={colors.primary} />
                  </View>
                }
                title="Quick Demo Access"
                subtitle="Switch between CTO, Manager, Lead & Member roles"
                right={<Badge label="Prototype" tone="primary" />}
                onPress={() => setDemoSheetVisible(true)}
                showChevron
              />
            </Card>

            <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, textAlign: 'center', marginTop: SPACING.lg }]}>
              Simulated authentication for prototype evaluation • Password: demo123
            </Text>
          </>
        ) : null}
      </KeyboardAvoidingView>

      {/* Demo Accounts Bottom Sheet */}
      <BottomSheetModal
        visible={demoSheetVisible}
        title="Select Demo Account"
        onClose={() => setDemoSheetVisible(false)}>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginBottom: SPACING.md }]}>
          Prototype mode: choose any role to evaluate dashboards and Team A vs. Team B isolation.
        </Text>
        <ScrollView showsVerticalScrollIndicator={false}>
          {DEMO_ACCOUNT_PRESETS.map((preset, idx) => (
            <ListRow
              key={preset.employeeId}
              title={preset.label}
              subtitle={preset.subtitle}
              right={<Badge label={ROLE_SHORT_LABELS[preset.role]} tone="info" />}
              onPress={() => handleQuickDemo(preset.employeeId)}
              showDivider={idx < DEMO_ACCOUNT_PRESETS.length - 1}
            />
          ))}
        </ScrollView>
      </BottomSheetModal>

      {/* Forgot Password Modal */}
      <Modal
        visible={forgotModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setForgotModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>Reset Password</Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 6, marginBottom: SPACING.lg }]}>
              Password resets are managed securely by your administrator. Please contact your CTO or Manager if you cannot sign in.
            </Text>
            <PrimaryButton
              title="Close"
              variant="secondary"
              onPress={() => setForgotModalVisible(false)}
            />
          </Card>
        </View>
      </Modal>
      <NetworkSimulatorSheet visible={networkSimVisible} onClose={() => setNetworkSimVisible(false)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
  },
  authWrap: {
    width: '100%',
  },
  webAuthWrap: {
    maxWidth: 460,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.xl,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBlock: {
    marginBottom: SPACING.xl,
  },
  errorBox: {
    padding: SPACING.md,
    borderRadius: RADII.sm,
    marginBottom: SPACING.lg,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 48,
    gap: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    paddingVertical: 10,
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toggleTrack: {
    width: 38,
    height: 22,
    borderRadius: 11,
    padding: 2,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 18,
    height: 18,
    borderRadius: 9,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 2,
    elevation: 2,
  },
  demoIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.screen,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
});
