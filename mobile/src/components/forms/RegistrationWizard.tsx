import React, { useEffect, useMemo, useState } from 'react';
import { TextInput } from 'react-native';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { extractApiErrorMessage } from '@/config/api';
import {
  NEPAL_MUNICIPALITIES,
  NEPAL_PROVINCES,
  RESCUER_DESIGNATIONS,
  RESCUER_ORGANIZATION_TYPES,
} from '@/constants/nepalLocations';
import { BrandColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { PickedDocumentAsset } from '@/types/auth';
import {
  FilteredInput,
  filterDateOfBirthInput,
  filterEmailInput,
  filterFullNameInput,
  filterOrganizationNameInput,
  filterPhoneInput,
  validateConfirmPassword,
  validateDateOfBirth,
  validateEmail,
  validateFullName,
  validateOrganizationName,
  validatePassword,
  validatePhone,
  sanitizeOtp,
} from '@/utils/formValidation';
import { BrandHeader } from '@/components/common/BrandHeader';
import { DocumentUploadCard } from '@/components/cards/DocumentUploadCard';
import { FormField, PasswordField } from '@/components/forms/FormField';
import { SelectModal } from '@/components/forms/SelectModal';
import { StepIndicator } from '@/components/forms/StepIndicator';

interface RegistrationWizardProps {
  applicantType: 'user' | 'rescuer';
}

function ConsentCheckbox({
  checked,
  onToggle,
  title,
  description,
  error,
}: {
  error?: string;
  checked: boolean;
  onToggle: () => void;
  title: string;
  description: string;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.consentBox,
        checked && styles.consentBoxChecked,
        error ? styles.consentBoxError : null,
      ]}
      onPress={onToggle}
      activeOpacity={0.8}
    >
      <Ionicons
        name={checked ? 'checkbox' : 'square-outline'}
        size={22}
        color={checked ? BrandColors.sensorTeal : '#64748B'}
        style={styles.consentIcon}
      />
      <View style={styles.consentTextBlock}>
        <Text style={styles.consentTitle}>{title}</Text>
        <Text style={styles.consentDesc}>{description}</Text>
        {error ? <Text style={styles.consentError}>{error}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

export function RegistrationWizard({ applicantType }: RegistrationWizardProps) {
  const router = useRouter();
  const { applyAuthenticatedSession } = useAuth();
  const isRescuer = applicantType === 'rescuer';

  const stepLabels = isRescuer
    ? ['Personal', 'Address & Org', 'Documents', 'Security']
    : ['Personal', 'Address', 'Citizenship', 'Security'];

  const [step, setStep] = useState(0);
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [otpNow, setOtpNow] = useState(Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  useEffect(() => {
    if (!awaitingOtp) return;
    const timer = setInterval(() => setOtpNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [awaitingOtp]);

  // Step 1: Personal
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  // Step 2: Address (+ Organization for Rescuer)
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState('');
  const [designation, setDesignation] = useState('');

  // Step 3: Documents
  const [citizenshipFront, setCitizenshipFront] =
    useState<PickedDocumentAsset | null>(null);
  const [citizenshipBack, setCitizenshipBack] =
    useState<PickedDocumentAsset | null>(null);
  const [employeeIdCard, setEmployeeIdCard] =
    useState<PickedDocumentAsset | null>(null);
  const [professionalCertificate, setProfessionalCertificate] =
    useState<PickedDocumentAsset | null>(null);

  // Step 4: Security & Consent
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [identityConsentAccepted, setIdentityConsentAccepted] = useState(false);

  const provinceOptions = useMemo(() => Object.keys(NEPAL_PROVINCES), []);
  const districtOptions = useMemo(
    () => (province ? NEPAL_PROVINCES[province] || [] : []),
    [province]
  );
  const municipalityOptions = useMemo(
    () => (district ? NEPAL_MUNICIPALITIES[district] || [] : []),
    [district]
  );

  const setFieldError = (field: string, error = '') =>
    setFieldErrors((prev) => ({ ...prev, [field]: error }));

  const filterField =
    (field: string, filter: (value: string) => FilteredInput, setter: (value: string) => void) =>
    (raw: string) => {
      const { value, error } = filter(raw);
      setter(value);
      setFieldError(field, error);
    };

  const selectField =
    <T,>(field: string, setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setFieldError(field);
    };

  const validateCurrentStep = (): boolean => {
    const errors: Record<string, string> = {};
    setFormError(null);

    if (step === 0) {
      const nameError = validateFullName(fullName);
      if (nameError) errors.fullName = nameError;
      const emailError = validateEmail(email);
      if (emailError) errors.email = emailError;
      const phoneError = validatePhone(phone);
      if (phoneError) errors.phone = phoneError;
      const dobError = validateDateOfBirth(dateOfBirth);
      if (dobError) errors.dateOfBirth = dobError;
    }

    if (step === 1) {
      if (!provinceOptions.includes(province)) errors.province = 'Select a province.';
      if (!districtOptions.includes(district)) errors.district = 'Select a district.';
      if (!municipalityOptions.includes(municipality)) {
        errors.municipality = 'Select your municipality or rural municipality.';
      }

      if (isRescuer) {
        const orgError = validateOrganizationName(organizationName);
        if (orgError) errors.organizationName = orgError;
        if (!RESCUER_ORGANIZATION_TYPES.includes(organizationType)) {
          errors.organizationType = 'Select organization type.';
        }
        if (!RESCUER_DESIGNATIONS.includes(designation)) {
          errors.designation = 'Select your designation or rank.';
        }
      }
    }

    if (step === 2) {
      if (!citizenshipFront) {
        errors.citizenshipFront = 'Citizenship front photograph is required.';
      }
      if (!citizenshipBack) {
        errors.citizenshipBack = 'Citizenship back photograph is required.';
      }
      if (isRescuer && !employeeIdCard) {
        errors.employeeIdCard = 'Official employee/organization ID card is required.';
      }
      if (isRescuer && !professionalCertificate) {
        errors.professionalCertificate =
          'Professional certificate or authorization letter is required.';
      }
    }

    if (step === 3) {
      const passwordError = validatePassword(password);
      if (passwordError) errors.password = passwordError;
      const confirmError = validateConfirmPassword(password, confirmPassword);
      if (confirmError) errors.confirmPassword = confirmError;
      if (!termsAccepted) errors.termsAccepted = 'Accept the Terms and Conditions.';
      if (!privacyAccepted) errors.privacyAccepted = 'Accept the Privacy Notice.';
      if (!identityConsentAccepted) {
        errors.identityConsentAccepted = 'Give your Identity Verification Consent.';
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((prev) => Math.min(prev + 1, stepLabels.length - 1));
  };

  const handleBack = () => {
    setFormError(null);
    setFieldErrors({});
    if (awaitingOtp) {
      setFormError('Enter the code from your email, or wait for this registration request to expire before starting again.');
      return;
    }
    if (step === 0) {
      router.back();
    } else {
      setStep((prev) => prev - 1);
    }
  };

  const handleSubmit = async () => {
    if (!validateCurrentStep()) return;
    if (!citizenshipFront || !citizenshipBack) return;

    setSubmitting(true);
    setFormError(null);

    try {
      const commonPayload = {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        dateOfBirth: dateOfBirth.trim(),
        province,
        district,
        municipality: municipality.trim(),
        password,
        confirmPassword,
        termsAccepted,
        privacyAccepted,
        identityConsentAccepted,
        citizenshipFront,
        citizenshipBack,
      };

      const res = isRescuer
        ? await authApi.registerRescuer({
            ...commonPayload,
            organizationName: organizationName.trim(),
            organizationType,
            designation,
            employeeIdCard: employeeIdCard!,
            professionalCertificate: professionalCertificate!,
          })
        : await authApi.registerUser(commonPayload);

      setOtpEmail(res.email);
      setOtpCode('');
      setResendSeconds(res.resendAfterSeconds || 60);
      setOtpExpiresAt(Date.now() + (res.expiresInSeconds || 600) * 1000);
      setAwaitingOtp(true);
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!/^\d{6}$/.test(otpCode)) {
      setFormError('Enter the 6-digit code from your email.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await authApi.verifyRegistrationOtp(otpEmail, otpCode);
      await applyAuthenticatedSession(res.user, res.accessToken, res.refreshToken);
      router.replace('/verification-status');
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await authApi.resendRegistrationOtp(otpEmail);
      setOtpCode('');
      setResendSeconds(res.resendAfterSeconds || 60);
      setOtpExpiresAt(Date.now() + (res.expiresInSeconds || 600) * 1000);
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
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
          <BrandHeader
            title={isRescuer ? 'Rescuer Registration' : 'Citizen User Registration'}
            subtitle={
              isRescuer
                ? 'Verified credentials required before rescuer portal activation.'
                : 'Complete identity verification to unlock full citizen reporting.'
            }
            onBack={handleBack}
          />

          {awaitingOtp ? null : <StepIndicator steps={stepLabels} currentStep={step} />}

          {formError ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color="#DC2626" />
              <Text style={styles.errorBannerText}>{formError}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            {awaitingOtp ? (
              <View>
                <Text style={styles.sectionHeading}>Verify your email</Text>
                <Text style={styles.otpHelp}>
                  We sent a 6-digit code to {otpEmail}. Enter it to create your account.
                  {otpExpiresAt
                    ? ` The code expires in ${Math.max(0, Math.ceil((otpExpiresAt - otpNow) / 1000))} seconds.`
                    : ''}
                </Text>
                <TextInput
                  style={styles.otpInput}
                  value={otpCode}
                  onChangeText={(value) => setOtpCode(sanitizeOtp(value))}
                  keyboardType="number-pad"
                  placeholder="6-digit code"
                  placeholderTextColor="#94A3B8"
                  maxLength={6}
                />
                <TouchableOpacity
                  style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                  onPress={handleVerifyOtp}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Verify code and create account</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.resendBtn}
                  onPress={handleResendOtp}
                  disabled={submitting || resendSeconds > 0}
                >
                  <Text style={styles.resendText}>
                    {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : 'Resend code'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : step === 0 ? (
              <View>
                <Text style={styles.sectionHeading}>Personal Information</Text>
                <FormField
                  label="Full Name"
                  required
                  iconName="person-outline"
                  placeholder="e.g. Sita Gurung"
                  value={fullName}
                  onChangeText={(value) => {
                    const { name, error } = filterFullNameInput(value);
                    setFullName(name);
                    setFieldErrors((prev) => ({ ...prev, fullName: error }));
                  }}
                  autoCapitalize="words"
                  error={fieldErrors.fullName}
                />
                <FormField
                  label="Email Address"
                  required
                  iconName="mail-outline"
                  placeholder="name@example.com"
                  value={email}
                  onChangeText={filterField('email', filterEmailInput, setEmail)}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  error={fieldErrors.email}
                />
                <FormField
                  label="Phone Number"
                  required
                  iconName="call-outline"
                  placeholder="98XXXXXXXX"
                  value={phone}
                  onChangeText={filterField('phone', filterPhoneInput, setPhone)}
                  keyboardType="number-pad"
                  error={fieldErrors.phone}
                />
                <FormField
                  label="Date of Birth (YYYY-MM-DD)"
                  required
                  iconName="calendar-outline"
                  placeholder="1999-05-14"
                  value={dateOfBirth}
                  onChangeText={filterField('dateOfBirth', filterDateOfBirthInput, setDateOfBirth)}
                  keyboardType="number-pad"
                  error={fieldErrors.dateOfBirth}
                />
              </View>
            ) : null}

            {!awaitingOtp && step === 1 ? (
              <View>
                <Text style={styles.sectionHeading}>Location Details (Nepal)</Text>
                <SelectModal
                  label="Province"
                  required
                  value={province}
                  placeholder="Select Province"
                  options={provinceOptions}
                  onSelect={(val) => {
                    setProvince(val);
                    setFieldError('province');
                    setDistrict('');
                    setMunicipality('');
                  }}
                  error={fieldErrors.province}
                />
                <SelectModal
                  label="District"
                  required
                  value={district}
                  placeholder={
                    province ? 'Select District' : 'Select Province first'
                  }
                  options={districtOptions}
                  disabled={!province}
                  onSelect={(val) => {
                    setDistrict(val);
                    setFieldError('district');
                    setMunicipality('');
                  }}
                  error={fieldErrors.district}
                />
                <SelectModal
                  label="Municipality / Rural Municipality"
                  required
                  value={municipality}
                  placeholder={
                    district ? 'Select Municipality' : 'Select District first'
                  }
                  options={municipalityOptions}
                  disabled={!district}
                  onSelect={selectField('municipality', setMunicipality)}
                  error={fieldErrors.municipality}
                />

                {isRescuer ? (
                  <View style={styles.orgDivider}>
                    <Text style={styles.sectionHeading}>
                      Organization & Responder Credentials
                    </Text>
                    <FormField
                      label="Organization Name"
                      required
                      iconName="business-outline"
                      placeholder="e.g. Nepal Red Cross Society"
                      value={organizationName}
                      onChangeText={filterField(
                        'organizationName',
                        filterOrganizationNameInput,
                        setOrganizationName
                      )}
                      error={fieldErrors.organizationName}
                    />
                    <SelectModal
                      label="Organization Type"
                      required
                      value={organizationType}
                      placeholder="Select Organization Type"
                      options={RESCUER_ORGANIZATION_TYPES}
                      onSelect={selectField('organizationType', setOrganizationType)}
                      error={fieldErrors.organizationType}
                    />
                    <SelectModal
                      label="Designation / Rank"
                      required
                      value={designation}
                      placeholder="Select Designation / Rank"
                      options={RESCUER_DESIGNATIONS}
                      onSelect={selectField('designation', setDesignation)}
                      error={fieldErrors.designation}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            {!awaitingOtp && step === 2 ? (
              <View>
                <Text style={styles.sectionHeading}>
                  Identity & Verification Documents
                </Text>
                <View style={styles.privacyNoticePill}>
                  <Ionicons name="lock-closed" size={14} color={BrandColors.sensorTeal} />
                  <Text style={styles.privacyNoticeText}>
                    Documents are stored in private server storage (never public URLs) and
                    used strictly for identity verification. For dev demos, use sample/fictional IDs.
                  </Text>
                </View>

                <DocumentUploadCard
                  title="Nepalese Citizenship (Front Side)"
                  subtitle="Clear photo showing front details (JPEG/PNG/WEBP, max 5 MB)"
                  required
                  value={citizenshipFront}
                  onChange={selectField('citizenshipFront', setCitizenshipFront)}
                  error={fieldErrors.citizenshipFront}
                />
                <DocumentUploadCard
                  title="Nepalese Citizenship (Back Side)"
                  subtitle="Clear photo showing back details (JPEG/PNG/WEBP, max 5 MB)"
                  required
                  value={citizenshipBack}
                  onChange={selectField('citizenshipBack', setCitizenshipBack)}
                  error={fieldErrors.citizenshipBack}
                />

                {isRescuer ? (
                  <>
                    <DocumentUploadCard
                      title="Official Employee / Organization ID Card"
                      subtitle="Issued by your emergency response agency or NGO"
                      required
                      value={employeeIdCard}
                      onChange={selectField('employeeIdCard', setEmployeeIdCard)}
                      error={fieldErrors.employeeIdCard}
                    />
                    <DocumentUploadCard
                      title="Professional Certificate / Authorization Letter"
                      subtitle="Training certificate or official deployment authorization"
                      required
                      value={professionalCertificate}
                      onChange={selectField('professionalCertificate', setProfessionalCertificate)}
                      error={fieldErrors.professionalCertificate}
                    />
                  </>
                ) : null}
              </View>
            ) : null}

            {!awaitingOtp && step === 3 ? (
              <View>
                <Text style={styles.sectionHeading}>Password & Legal Consent</Text>
                <PasswordField
                  label="Password"
                  required
                  iconName="lock-closed-outline"
                  placeholder="Min 8 chars, letters & numbers"
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    setFieldErrors((prev) => ({ ...prev, password: '', confirmPassword: '' }));
                  }}
                  visible={showPassword}
                  onToggleVisible={() => setShowPassword((v) => !v)}
                  error={fieldErrors.password}
                />
                <PasswordField
                  label="Confirm Password"
                  required
                  iconName="shield-checkmark-outline"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChangeText={selectField('confirmPassword', setConfirmPassword)}
                  visible={showPassword}
                  onToggleVisible={() => setShowPassword((v) => !v)}
                  error={fieldErrors.confirmPassword}
                />

                <Text style={styles.consentHeading}>Required Agreements</Text>
                <ConsentCheckbox
                  checked={termsAccepted}
                  error={fieldErrors.termsAccepted}
                  onToggle={() => {
                    setTermsAccepted((v) => !v);
                    setFieldError('termsAccepted');
                  }}
                  title="Terms and Conditions"
                  description="I agree to use SurakshaAI responsibly and submit truthful information."
                />
                <ConsentCheckbox
                  checked={privacyAccepted}
                  error={fieldErrors.privacyAccepted}
                  onToggle={() => {
                    setPrivacyAccepted((v) => !v);
                    setFieldError('privacyAccepted');
                  }}
                  title="Privacy & Retention Notice"
                  description="I understand my personal details and documents are stored securely under a 365-day verification retention policy."
                />
                <ConsentCheckbox
                  checked={identityConsentAccepted}
                  error={fieldErrors.identityConsentAccepted}
                  onToggle={() => {
                    setIdentityConsentAccepted((v) => !v);
                    setFieldError('identityConsentAccepted');
                  }}
                  title="Identity Verification Consent"
                  description="I consent to SurakshaAI administrators reviewing my uploaded documents for account verification."
                />

                <View style={styles.reviewBox}>
                  <Text style={styles.reviewTitle}>Application Summary</Text>
                  <Text style={styles.reviewLine}>Name: {fullName}</Text>
                  <Text style={styles.reviewLine}>Email: {email}</Text>
                  <Text style={styles.reviewLine}>
                    Location: {municipality}, {district}, {province}
                  </Text>
                  {isRescuer ? (
                    <Text style={styles.reviewLine}>
                      Organization: {organizationName} ({designation})
                    </Text>
                  ) : null}
                  <Text style={styles.reviewLine}>
                    Documents attached:{' '}
                    {isRescuer ? '4 / 4 required' : '2 / 2 required'}
                  </Text>
                </View>
              </View>
            ) : null}

            {awaitingOtp ? null : (
            <View style={styles.footerButtons}>
              {step < stepLabels.length - 1 ? (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleNext}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryBtnText}>Continue</Text>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                  onPress={handleSubmit}
                  disabled={submitting}
                  activeOpacity={0.85}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>
                        Confirm Registration
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
            )}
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
    paddingTop: 12,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: BrandColors.primaryNavy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 12,
  },
  orgDivider: {
    marginTop: 12,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  privacyNoticePill: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  privacyNoticeText: {
    flex: 1,
    fontSize: 11,
    color: '#0369A1',
    lineHeight: 16,
  },
  consentHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginTop: 6,
    marginBottom: 8,
  },
  consentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  consentBoxChecked: {
    backgroundColor: '#F0F9FF',
    borderColor: '#7DD3FC',
  },
  consentBoxError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#DC2626',
  },
  consentError: {
    fontSize: 11,
    fontWeight: '600',
    color: '#DC2626',
    marginTop: 4,
  },
  consentIcon: {
    marginRight: 10,
    marginTop: 1,
  },
  consentTextBlock: {
    flex: 1,
  },
  consentTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  consentDesc: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  reviewBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reviewTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 4,
  },
  reviewLine: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  footerButtons: {
    marginTop: 18,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: BrandColors.primaryNavy,
    paddingVertical: 14,
    borderRadius: 12,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  otpHelp: {
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
    marginBottom: 12,
  },
  otpInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 20,
    letterSpacing: 4,
    marginBottom: 14,
    color: BrandColors.primaryNavy,
  },
  resendBtn: {
    marginTop: 12,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  resendText: {
    fontSize: 14,
    fontWeight: '700',
    color: BrandColors.sensorTeal,
  },
});
