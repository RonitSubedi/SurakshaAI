import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthDocumentImage } from '@/components/common/AuthDocumentImage';
import { BrandHeader } from '@/components/common/BrandHeader';
import { DocumentUploadCard } from '@/components/cards/DocumentUploadCard';
import { RoleBadge, VerificationBadge } from '@/components/common/StatusBadge';
import { extractApiErrorMessage } from '@/config/api';
import { BrandColors } from '@/constants/theme';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { sanitizeOtp } from '@/utils/formValidation';
import {
  PickedDocumentAsset,
  VerificationApplicationDTO,
} from '@/types/auth';

export default function VerificationStatusScreen() {
  const router = useRouter();
  const { user, signOut, refreshProfile } = useAuth();

  const [application, setApplication] =
    useState<VerificationApplicationDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Email verification
  const { emailCode: delivery } = useLocalSearchParams<{ emailCode?: string }>();
  const [emailCode, setEmailCode] = useState('');
  const [emailCodeError, setEmailCodeError] = useState(
    delivery === 'failed'
      ? 'Your application was submitted, but the code could not be emailed. Tap "Send a new code" to try again.'
      : ''
  );
  const [emailNotice, setEmailNotice] = useState(
    delivery === 'sent'
      ? 'Application submitted. We emailed you a code that expires in 10 minutes.'
      : ''
  );
  const [resendingCode, setResendingCode] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  // Resubmission
  const [showResubmitForm, setShowResubmitForm] = useState(false);
  const [citizenshipFront, setCitizenshipFront] =
    useState<PickedDocumentAsset | null>(null);
  const [citizenshipBack, setCitizenshipBack] =
    useState<PickedDocumentAsset | null>(null);
  const [employeeIdCard, setEmployeeIdCard] =
    useState<PickedDocumentAsset | null>(null);
  const [professionalCertificate, setProfessionalCertificate] =
    useState<PickedDocumentAsset | null>(null);
  const [resubmitting, setResubmitting] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const data = await authApi.getVerificationStatus();
      setApplication(data.application);
      setLoadError(null);
      if (data.user.verificationStatus === 'approved' || data.user.role === 'admin') {
        await refreshProfile();
        router.replace(resolveDashboardRoute(data.user));
      }
    } catch (err) {
      setLoadError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshProfile, router]);

  useEffect(() => {
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.verificationStatus === 'approved' || user.role === 'admin') {
      router.replace(resolveDashboardRoute(user));
      return;
    }
    let active = true;
    authApi
      .getVerificationStatus()
      .then(async (data) => {
        if (!active) return;
        setApplication(data.application);
        if (data.user.verificationStatus === 'approved' || data.user.role === 'admin') {
          await refreshProfile();
          router.replace(resolveDashboardRoute(data.user));
        }
      })
      .catch((err) => {
        if (active) setLoadError(extractApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, refreshProfile, router]);

  if (!user) return null;

  const isRescuer = user.role === 'rescuer';
  const status = user.verificationStatus;
  const isRejectedOrResubmit =
    status === 'rejected' || status === 'resubmission_required';

  const handleVerifyEmail = async () => {
    if (!/^\d{6}$/.test(emailCode)) {
      setEmailCodeError('Enter the 6-digit email verification code.');
      return;
    }
    setEmailCodeError('');
    setVerifyingEmail(true);
    try {
      await authApi.verifyEmail(user.email, emailCode.trim());
      await refreshProfile();
      setEmailNotice('Your email address has been verified.');
    } catch (err) {
      setEmailCodeError(extractApiErrorMessage(err));
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleResendEmailCode = async () => {
    setResendingCode(true);
    setEmailCodeError('');
    setEmailNotice('');
    try {
      const res = await authApi.resendEmailVerification();
      setEmailCode('');
      setEmailNotice(res.message);
    } catch (err) {
      setEmailCodeError(extractApiErrorMessage(err));
    } finally {
      setResendingCode(false);
    }
  };

  const handleResubmit = async () => {
    if (
      !citizenshipFront &&
      !citizenshipBack &&
      !employeeIdCard &&
      !professionalCertificate
    ) {
      Alert.alert(
        'No Document Selected',
        'Please attach at least one updated photograph to resubmit.'
      );
      return;
    }

    setResubmitting(true);
    try {
      const result = await authApi.resubmitDocuments({
        citizenshipFront,
        citizenshipBack,
        employeeIdCard,
        professionalCertificate,
      });
      setApplication(result.application);
      setShowResubmitForm(false);
      setCitizenshipFront(null);
      setCitizenshipBack(null);
      setEmployeeIdCard(null);
      setProfessionalCertificate(null);
      await refreshProfile();
      Alert.alert('Resubmitted', 'Your updated documents are now pending admin review.');
    } catch (err) {
      Alert.alert('Resubmission Failed', extractApiErrorMessage(err));
    } finally {
      setResubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadStatus();
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loadError ? <Text style={styles.formError}>{loadError}</Text> : null}

        <BrandHeader
          title={
            isRejectedOrResubmit
              ? 'Application Action Required'
              : isRescuer
                ? 'Rescuer Verification Status'
                : 'Identity verification pending'
          }
          subtitle={`Welcome, ${user.fullName}`}
          rightAction={{
            label: 'Logout',
            icon: 'log-out-outline',
            onPress: signOut,
            destructive: true,
          }}
        />

        {/* Email Verification Box if not yet verified */}
        {!user.emailVerified ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Verify Email Address</Text>
            <Text style={styles.mutedText}>
              Enter the 6-digit verification code sent to {user.email}. Check your spam folder if you cannot find it.
            </Text>
            <View style={styles.emailRow}>
              <TextInput
                style={styles.codeInput}
                placeholder="6-digit code"
                placeholderTextColor="#94A3B8"
                value={emailCode}
                onChangeText={(value) => {
                  setEmailCode(sanitizeOtp(value));
                  setEmailCodeError(/\D/.test(value) ? 'The code can contain numbers only.' : '');
                }}
                keyboardType="number-pad"
              />
              <TouchableOpacity
                style={styles.verifySmallBtn}
                onPress={handleVerifyEmail}
                disabled={verifyingEmail}
              >
                {verifyingEmail ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.verifySmallText}>Verify</Text>
                )}
              </TouchableOpacity>
            </View>
            {emailNotice ? <Text style={styles.emailNotice}>{emailNotice}</Text> : null}
            {emailCodeError ? <Text style={styles.formError}>{emailCodeError}</Text> : null}
            <TouchableOpacity onPress={handleResendEmailCode} disabled={resendingCode}>
              <Text style={styles.resendLink}>{resendingCode ? 'Sending code...' : 'Send a new code'}</Text>
            </TouchableOpacity>
          </View>
        ) : emailNotice ? (
          <View style={styles.sectionCard}>
            <Text style={styles.emailNotice}>{emailNotice}</Text>
          </View>
        ) : null}

        {/* Verification Status Summary Card */}
        <View
          style={[
            styles.statusCard,
            isRejectedOrResubmit ? styles.statusCardAlert : styles.statusCardPending,
          ]}
        >
          <View style={styles.badgeRow}>
            <RoleBadge role={user.role} />
            <VerificationBadge status={status} />
          </View>

          <Text style={styles.statusTitle}>
            {status === 'pending'
              ? 'Identity Verification Under Review'
              : status === 'rejected'
                ? 'Application Rejected'
                : 'Document Resubmission Requested'}
          </Text>

          <Text style={styles.statusDescription}>
            {status === 'pending'
              ? isRescuer
                ? 'An administrator is reviewing your citizenship, employee ID card, and professional credentials. Verified rescuer features remain locked until approval.'
                : 'An administrator is verifying your Nepalese citizenship photographs. Public emergency contacts remain accessible while your full dashboard unlocks upon approval.'
              : user.rejectionReason ||
                user.resubmissionNote ||
                application?.decisionReason ||
                'Please upload clearer verification documents and resubmit your application.'}
          </Text>

          <View style={styles.refBox}>
            <Text style={styles.refLabel}>Application Reference Number</Text>
            <Text style={styles.refValue}>
              {user.applicationReferenceNumber ||
                application?.applicationReferenceNumber ||
                'Assigned'}
            </Text>
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.refreshBtn}
              onPress={() => {
                setRefreshing(true);
                loadStatus();
              }}
            >
              <Ionicons name="refresh" size={16} color={BrandColors.primaryNavy} />
              <Text style={styles.refreshBtnText}>Check Status</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.resubmitToggleBtn}
              onPress={() => setShowResubmitForm((v) => !v)}
            >
              <Ionicons name="cloud-upload-outline" size={16} color="#FFFFFF" />
              <Text style={styles.resubmitToggleText}>
                {showResubmitForm ? 'Hide Upload' : 'Resubmit Documents'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Resubmission Upload Section */}
        {showResubmitForm ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Upload Updated Documents</Text>
            <DocumentUploadCard
              title="Citizenship Front Side"
              subtitle="Upload replacement if blurry or cropped"
              value={citizenshipFront}
              onChange={setCitizenshipFront}
            />
            <DocumentUploadCard
              title="Citizenship Back Side"
              subtitle="Upload replacement if blurry or cropped"
              value={citizenshipBack}
              onChange={setCitizenshipBack}
            />
            {isRescuer ? (
              <>
                <DocumentUploadCard
                  title="Official Employee / Organization ID Card"
                  subtitle="Replace employee ID card if requested"
                  value={employeeIdCard}
                  onChange={setEmployeeIdCard}
                />
                <DocumentUploadCard
                  title="Professional Certificate / Authorization"
                  subtitle="Replace certificate if requested"
                  value={professionalCertificate}
                  onChange={setProfessionalCertificate}
                />
              </>
            ) : null}

            <TouchableOpacity
              style={[styles.primaryBtn, resubmitting && styles.disabled]}
              onPress={handleResubmit}
              disabled={resubmitting}
            >
              {resubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Submit Updated Documents</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Public Emergency Access (Never Blocked!) */}
        <View style={styles.publicBanner}>
          <View style={styles.publicIcon}>
            <Ionicons name="medkit" size={22} color="#DC2626" />
          </View>
          <View style={styles.publicBody}>
            <Text style={styles.publicTitle}>Public Emergency Contacts & Info</Text>
            <Text style={styles.publicSub}>
              Available immediately even while your account is pending verification.
            </Text>
          </View>
        </View>

        {user.role === 'user' ? (
          <View style={styles.publicBanner}>
            <View style={[styles.publicIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="warning" size={22} color="#B45309" />
            </View>
            <View style={styles.publicBody}>
              <Text style={styles.publicTitle}>Disaster alerts after approval</Text>
              <Text style={styles.publicSub}>
                Emergency numbers stay available while identity verification is pending. The Home and Alerts pages open after administrator approval.
              </Text>
            </View>
          </View>
        ) : null}

        {/* Profile Information */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Submitted Profile Information</Text>
          <View style={styles.infoLine}>
            <Text style={styles.infoKey}>Full Name</Text>
            <Text style={styles.infoVal}>{user.fullName}</Text>
          </View>
          <View style={styles.infoLine}>
            <Text style={styles.infoKey}>Email</Text>
            <Text style={styles.infoVal}>{user.email}</Text>
          </View>
          <View style={styles.infoLine}>
            <Text style={styles.infoKey}>Phone</Text>
            <Text style={styles.infoVal}>{user.phone || '—'}</Text>
          </View>
          <View style={styles.infoLine}>
            <Text style={styles.infoKey}>Address</Text>
            <Text style={styles.infoVal}>
              {user.address
                ? `${user.address.municipality}, ${user.address.district}, ${user.address.province}`
                : '—'}
            </Text>
          </View>
          {user.rescuerProfile ? (
            <>
              <View style={styles.infoLine}>
                <Text style={styles.infoKey}>Organization</Text>
                <Text style={styles.infoVal}>{user.rescuerProfile.organizationName}</Text>
              </View>
              <View style={styles.infoLine}>
                <Text style={styles.infoKey}>Designation / Rank</Text>
                <Text style={styles.infoVal}>
                  {user.rescuerProfile.designation}
                  {user.rescuerProfile.employeeId
                    ? ` (${user.rescuerProfile.employeeId})`
                    : ''}
                </Text>
              </View>
            </>
          ) : null}
        </View>

        {/* Own Submitted Documents Preview */}
        {loading ? (
          <ActivityIndicator color={BrandColors.sensorTeal} />
        ) : application && application.documents.length > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Submitted Private Documents</Text>
            {application.documents.map((doc) => (
              <AuthDocumentImage
                key={doc.id}
                uri={authApi.getOwnDocumentUrl(doc.id)}
                label={doc.documentType.replace(/_/g, ' ').toUpperCase()}
                mimeType={doc.mimeType}
                originalFileName={doc.originalFileName}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  formError: { color: '#DC2626', fontSize: 12, fontWeight: '600', marginTop: 8 },
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  statusCard: {
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    marginBottom: 16,
  },
  statusCardPending: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  statusCardAlert: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  statusTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
  },
  statusDescription: {
    fontSize: 12,
    color: '#334155',
    marginTop: 6,
    lineHeight: 18,
  },
  refBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  refLabel: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  refValue: {
    fontSize: 14,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  refreshBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 10,
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  resubmitToggleBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: BrandColors.primaryNavy,
    borderRadius: 10,
    paddingVertical: 10,
  },
  resubmitToggleText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  publicBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  publicIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  publicBody: { flex: 1 },
  publicTitle: { fontSize: 14, fontWeight: '700', color: BrandColors.primaryNavy },
  publicSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 10,
  },
  mutedText: { fontSize: 12, color: '#64748B', marginBottom: 10 },
  emailNotice: { color: '#0F766E', fontSize: 12, fontWeight: '600', marginTop: 8 },
  emailRow: { flexDirection: 'row', gap: 10 },
  codeInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: BrandColors.primaryNavy,
  },
  verifySmallBtn: {
    backgroundColor: BrandColors.sensorTeal,
    borderRadius: 10,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifySmallText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  resendLink: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.alertOrange,
    marginTop: 10,
  },
  infoLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  infoKey: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  infoVal: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
    flex: 1,
    textAlign: 'right',
  },
  primaryBtn: {
    backgroundColor: BrandColors.primaryNavy,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  disabled: { opacity: 0.6 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
