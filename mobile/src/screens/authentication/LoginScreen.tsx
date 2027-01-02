import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FormField, PasswordField } from '@/components/forms/FormField';
import {
  extractApiErrorCode,
  extractApiErrorEmail,
  extractApiErrorMessage,
  tokenStorage,
} from '@/config/api';
import { BrandColors } from '@/constants/theme';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { sanitizeOtp, validateLoginIdentifier } from '@/utils/formValidation';

export default function LoginScreen() {
  const router = useRouter();
  const { user, isRestoringSession, signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [emailCode, setEmailCode] = useState('');
  const [emailNotice, setEmailNotice] = useState<string | null>(null);

  useEffect(() => {
    tokenStorage.getRememberedLogin().then((saved) => {
      if (saved.rememberMe && saved.email) {
        setEmail(saved.email);
        setRememberMe(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!isRestoringSession && user) {
      router.replace(resolveDashboardRoute(user));
    }
  }, [isRestoringSession, user, router]);

  const handleSignIn = async () => {
    setErrorMessage(null);

    const rawIdentifier = email.trim();
    const isEmail = rawIdentifier.includes('@');
    const identifierError = validateLoginIdentifier(rawIdentifier);
    const passwordError = password ? '' : 'Please enter your password.';
    setFieldErrors({ email: identifierError || '', password: passwordError });
    if (identifierError || passwordError) return;

    const normalizedIdentifier = isEmail
      ? rawIdentifier.toLowerCase()
      : rawIdentifier;

    setLoading(true);
    try {
      const authenticatedUser = await signIn(
        normalizedIdentifier,
        password,
        rememberMe
      );
      router.replace(resolveDashboardRoute(authenticatedUser));
    } catch (err) {
      if (extractApiErrorCode(err) === 'EMAIL_NOT_VERIFIED') {
        const accountEmail =
          extractApiErrorEmail(err) ||
          (normalizedIdentifier.includes('@') ? normalizedIdentifier : '');
        setPendingEmail(accountEmail || null);
        setErrorMessage(extractApiErrorMessage(err));
        if (accountEmail) {
          try {
            const message = await authApi.resendAccountVerification(accountEmail);
            setEmailNotice(message);
          } catch (resendErr) {
            setEmailNotice(extractApiErrorMessage(resendErr));
          }
        }
      } else {
        setPendingEmail(null);
        setErrorMessage(extractApiErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyExistingEmail = async () => {
    if (!pendingEmail || !/^\d{6}$/.test(emailCode)) {
      setErrorMessage('Enter the 6-digit code from your email.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      await authApi.verifyEmail(pendingEmail, emailCode);
      const authenticatedUser = await signIn(pendingEmail, password, rememberMe);
      router.replace(resolveDashboardRoute(authenticatedUser));
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Official Brand Header */}
          <View style={styles.header}>
            <Image
              source={require('@/assets/images/header-logo.png')}
              style={styles.headerLogoImage}
              resizeMode="contain"
            />
            <Text style={styles.brandTagline}>
              AI-ASSISTED DISASTER INFORMATION VERIFICATION & ALERT SYSTEM
            </Text>
          </View>

          {/* Clean White Card */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Sign In to SurakshaAI</Text>
              <Text style={styles.cardSubtitle}>
                Enter your registered email and password. Your account role and
                verification status are determined securely by the server.
              </Text>
            </View>

            {errorMessage ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color="#DC2626" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {pendingEmail ? (
              <View style={styles.verifyBox}>
                <Text style={styles.verifyTitle}>Verify email to sign in</Text>
                <Text style={styles.verifyHelp}>
                  Enter the 6-digit code sent to {pendingEmail}.
                </Text>
                {emailNotice ? <Text style={styles.verifyHelp}>{emailNotice}</Text> : null}
                <TextInput
                  style={styles.codeInput}
                  value={emailCode}
                  onChangeText={(value) => setEmailCode(sanitizeOtp(value))}
                  keyboardType="number-pad"
                  placeholder="6-digit code"
                  placeholderTextColor="#94A3B8"
                  maxLength={6}
                />
                <TouchableOpacity
                  style={[styles.submitButton, loading && styles.submitButtonDisabled]}
                  onPress={handleVerifyExistingEmail}
                  disabled={loading}
                >
                  <Text style={styles.submitButtonText}>Verify email and sign in</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <FormField
              label="Email Address or Phone Number"
              required
              iconName="mail-outline"
              placeholder="name@example.com or 98XXXXXXXX"
              value={email}
              onChangeText={(value) => {
                setEmail(value.slice(0, 254));
                setFieldErrors((prev) => ({ ...prev, email: '' }));
              }}
              error={fieldErrors.email}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <PasswordField
              label="Password"
              required
              iconName="lock-closed-outline"
              placeholder="Enter your password"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                setFieldErrors((prev) => ({ ...prev, password: '' }));
              }}
              error={fieldErrors.password}
              visible={showPassword}
              onToggleVisible={() => setShowPassword((v) => !v)}
            />

            {/* Remember me & Forgot password row */}
            <View style={styles.optionsRow}>
              <TouchableOpacity
                style={styles.rememberRow}
                onPress={() => setRememberMe((v) => !v)}
                activeOpacity={0.75}
              >
                <Ionicons
                  name={rememberMe ? 'checkbox' : 'square-outline'}
                  size={19}
                  color={rememberMe ? BrandColors.sensorTeal : '#64748B'}
                />
                <Text style={styles.rememberText}>Remember me</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/forgot-password')}
                activeOpacity={0.75}
              >
                <Text style={styles.forgotText}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>

            {/* Primary Sign In CTA */}
            <TouchableOpacity
              style={[styles.submitButton, loading && styles.submitButtonDisabled]}
              onPress={handleSignIn}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitButtonText}>Sign In</Text>
              )}
            </TouchableOpacity>

            {/* Create Account CTA */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerLabel}>New to SurakshaAI?</Text>
              <View style={styles.dividerLine} />
            </View>

            <TouchableOpacity
              style={styles.createAccountButton}
              onPress={() => router.push('/signup')}
              activeOpacity={0.85}
            >
              <Ionicons
                name="person-add-outline"
                size={17}
                color={BrandColors.primaryNavy}
              />
              <Text style={styles.createAccountText}>Create Account</Text>
            </TouchableOpacity>
          </View>

          {/* Public Emergency Notice */}
          <View style={styles.emergencyNotice}>
            <Ionicons name="call" size={18} color="#B45309" />
            <Text style={styles.emergencyNoticeText}>
              Immediate emergency? Police{' '}
              <Text style={styles.emergencyNoticeBold}>100</Text>, Fire{' '}
              <Text style={styles.emergencyNoticeBold}>101</Text>, Ambulance{' '}
              <Text style={styles.emergencyNoticeBold}>102</Text>, disaster helpline{' '}
              <Text style={styles.emergencyNoticeBold}>1234</Text>.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 36,
  },
  header: {
    alignItems: 'center',
    marginBottom: 22,
  },
  headerLogoImage: {
    width: 245,
    height: 54,
    marginBottom: 6,
  },
  brandTagline: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 1.0,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    shadowColor: '#0B2D48',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 17,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '600',
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
    marginBottom: 16,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rememberText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  forgotText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.alertOrange,
  },
  submitButton: {
    backgroundColor: BrandColors.primaryNavy,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: BrandColors.primaryNavy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  submitButtonDisabled: {
    opacity: 0.65,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  verifyBox: {
    marginBottom: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  verifyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 4,
  },
  verifyHelp: {
    fontSize: 12,
    lineHeight: 18,
    color: '#334155',
    marginBottom: 8,
  },
  codeInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
    fontSize: 18,
    letterSpacing: 3,
    backgroundColor: '#FFFFFF',
    color: BrandColors.primaryNavy,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  createAccountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingVertical: 13,
    marginBottom: 10,
  },
  createAccountText: {
    fontSize: 14,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  guestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 12,
    paddingVertical: 13,
  },
  guestButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.sensorTeal,
  },
  emergencyNotice: {
    marginTop: 20,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emergencyNoticeText: {
    flex: 1,
    fontSize: 11,
    color: '#92400E',
    lineHeight: 16,
  },
  emergencyNoticeBold: {
    fontWeight: '800',
    color: '#B45309',
  },
});
