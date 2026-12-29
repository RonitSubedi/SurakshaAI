import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandHeader } from '@/components/common/BrandHeader';
import { FormField, PasswordField } from '@/components/forms/FormField';
import { extractApiErrorMessage } from '@/config/api';
import { BrandColors } from '@/constants/theme';
import { authApi } from '@/services/authentication/authApi';
import {
  filterEmailInput,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
} from '@/utils/formValidation';

const RESEND_SECONDS = 45;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'code' | 'password' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const inputs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const sendCode = async () => {
    setError(null);
    const emailError = validateEmail(email);
    setFieldErrors({ email: emailError || '' });
    if (emailError) return;
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(email.trim().toLowerCase());
      setDevCodeHint(res.devResetCode || null);
      setDigits(['', '', '', '', '', '']);
      setSecondsLeft(RESEND_SECONDS);
      setStep('code');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (code: string) => {
    setError(null);
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setLoading(true);
    try {
      const token = await authApi.verifyResetOtp(email.trim().toLowerCase(), code);
      setResetToken(token);
      setStep('password');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const onDigit = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) {
      const next = clean.slice(0, 6).split('');
      const filled = ['', '', '', '', '', ''];
      next.forEach((char, offset) => {
        if (index + offset < 6) filled[index + offset] = char;
      });
      setDigits(filled);
      const last = Math.min(5, index + next.length - 1);
      inputs.current[last]?.focus();
      if (filled.every(Boolean)) void verifyCode(filled.join(''));
      return;
    }
    const nextDigits = [...digits];
    nextDigits[index] = clean;
    setDigits(nextDigits);
    if (clean && index < 5) inputs.current[index + 1]?.focus();
    if (nextDigits.every(Boolean)) void verifyCode(nextDigits.join(''));
  };

  const savePassword = async () => {
    setError(null);
    const passwordError = validatePassword(newPassword, 12);
    const confirmError = validateConfirmPassword(newPassword, confirmPassword);
    setFieldErrors({ newPassword: passwordError || '', confirmPassword: confirmError || '' });
    if (passwordError || confirmError) return;
    setLoading(true);
    try {
      await authApi.resetPassword({
        email: email.trim().toLowerCase(),
        resetToken,
        newPassword,
        confirmPassword,
      });
      setStep('done');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <BrandHeader
            title={step === 'done' ? 'Password reset successful' : 'Reset password'}
            subtitle={
              step === 'email'
                ? 'Enter the email on your SurakshaAI account. We will send a 6-digit code if that account exists.'
                : step === 'code'
                  ? 'Enter the code from your email. It expires in 5 minutes.'
                  : step === 'password'
                    ? 'Choose a new password of at least 12 characters.'
                    : 'Sign in with your new password. Other signed-in devices have been signed out.'
            }
            onBack={() => (step === 'email' || step === 'done' ? router.back() : setStep('email'))}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {devCodeHint && step === 'code' ? (
            <Text style={styles.devHint}>
              Email is not configured on this server, so the code is shown here for development: {devCodeHint}
            </Text>
          ) : null}

          {step === 'email' ? (
            <>
              <FormField
                label="Email"
                required
                iconName="mail-outline"
                placeholder="name@example.com"
                value={email}
                onChangeText={(raw) => {
                  const { value, error: inputError } = filterEmailInput(raw);
                  setEmail(value);
                  setFieldErrors({ email: inputError });
                }}
                error={fieldErrors.email}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity style={styles.button} onPress={sendCode} disabled={loading}>
                {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Send verification code</Text>}
              </TouchableOpacity>
            </>
          ) : null}

          {step === 'code' ? (
            <>
              <View style={styles.codeRow}>
                {digits.map((digit, index) => (
                  <TextInput
                    key={index}
                    ref={(node) => {
                      inputs.current[index] = node;
                    }}
                    style={styles.codeBox}
                    value={digit}
                    onChangeText={(value) => onDigit(index, value)}
                    onKeyPress={({ nativeEvent }) => {
                      if (nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
                        inputs.current[index - 1]?.focus();
                      }
                    }}
                    keyboardType="number-pad"
                    maxLength={index === 0 ? 6 : 1}
                    textAlign="center"
                  />
                ))}
              </View>
              <TouchableOpacity
                style={styles.button}
                onPress={() => verifyCode(digits.join(''))}
                disabled={loading}
              >
                {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Verify code</Text>}
              </TouchableOpacity>
              <TouchableOpacity disabled={secondsLeft > 0 || loading} onPress={sendCode}>
                <Text style={styles.link}>
                  {secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : 'Resend code'}
                </Text>
              </TouchableOpacity>
            </>
          ) : null}

          {step === 'password' ? (
            <>
              <PasswordField
                label="New password"
                required
                placeholder="At least 12 characters"
                value={newPassword}
                onChangeText={(value) => {
                  setNewPassword(value);
                  setFieldErrors({});
                }}
                error={fieldErrors.newPassword}
                visible={showPassword}
                onToggleVisible={() => setShowPassword((value) => !value)}
              />
              <PasswordField
                label="Confirm password"
                required
                value={confirmPassword}
                onChangeText={(value) => {
                  setConfirmPassword(value);
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                }}
                error={fieldErrors.confirmPassword}
                visible={showPassword}
                onToggleVisible={() => setShowPassword((value) => !value)}
              />
              <Text style={styles.hint}>Use 12 or more characters, including a letter and a number.</Text>
              <TouchableOpacity style={styles.button} onPress={savePassword} disabled={loading}>
                {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Update password</Text>}
              </TouchableOpacity>
            </>
          ) : null}

          {step === 'done' ? (
            <TouchableOpacity style={styles.button} onPress={() => router.replace('/login')}>
              <Text style={styles.buttonText}>Back to sign in</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  scroll: { padding: 20, paddingBottom: 40 },
  error: { color: '#B42318', fontSize: 14, lineHeight: 20, marginBottom: 12 },
  devHint: { color: '#1D4ED8', fontSize: 14, lineHeight: 20, marginBottom: 12 },
  button: {
    marginTop: 8,
    minHeight: 52,
    borderRadius: 8,
    backgroundColor: BrandColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  codeBox: {
    width: 46,
    height: 54,
    borderWidth: 1,
    borderColor: '#E7E5E4',
    borderRadius: 8,
    fontSize: 22,
    color: '#1C1917',
    backgroundColor: '#FFFFFF',
  },
  link: { marginTop: 16, textAlign: 'center', color: '#1D4ED8', fontSize: 15, fontWeight: '600' },
  hint: { marginTop: 4, marginBottom: 8, color: '#57534E', fontSize: 13, lineHeight: 18 },
});
