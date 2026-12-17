import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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
import {
  AccountStatusBadge,
  RoleBadge,
  VerificationBadge,
} from '@/components/common/StatusBadge';
import { extractApiErrorMessage } from '@/config/api';
import { BrandColors } from '@/constants/theme';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { AuthUser, VerificationApplicationDTO } from '@/types/auth';

export default function AdminApplicationDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();

  const [application, setApplication] =
    useState<VerificationApplicationDTO | null>(null);
  const [applicantUser, setApplicantUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const [decisionMode, setDecisionMode] = useState<
    'reject' | 'resubmission' | null
  >(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'admin') {
      router.replace(resolveDashboardRoute(user));
    }
  }, [user, router]);

  const loadDetail = useCallback(async () => {
    if (!id || !user || user.role !== 'admin') return;
    try {
      const data = await authApi.getAdminApplicationDetail(id);
      setApplication(data.application);
      setApplicantUser(data.user);
    } catch (err) {
      Alert.alert('Error', extractApiErrorMessage(err));
      router.back();
    } finally {
      setLoading(false);
    }
  }, [id, user, router]);

  useEffect(() => {
    let active = true;
    if (!id || !user || user.role !== 'admin') return;
    authApi
      .getAdminApplicationDetail(id)
      .then((data) => {
        if (!active) return;
        setApplication(data.application);
        setApplicantUser(data.user);
      })
      .catch((err) => {
        if (!active) return;
        Alert.alert('Error', extractApiErrorMessage(err));
        router.back();
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, user, router]);

  if (!user || user.role !== 'admin') return null;

  const handleApprove = () => {
    if (!application) return;
    Alert.alert(
      'Approve Application',
      `Grant verified ${application.applicantRole} dashboard access to ${application.personalSnapshot.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            setProcessing(true);
            try {
              await authApi.approveApplication(application.id);
              await loadDetail();
              Alert.alert('Approved', 'Application status updated in MongoDB.');
            } catch (err) {
              Alert.alert('Error', extractApiErrorMessage(err));
            } finally {
              setProcessing(false);
            }
          },
        },
      ]
    );
  };

  const submitReasonDecision = async () => {
    if (!application || !decisionMode) return;
    if (reason.trim().length < 5) {
      Alert.alert('Reason Required', 'Enter a clear reason (min 5 characters).');
      return;
    }
    setProcessing(true);
    try {
      if (decisionMode === 'reject') {
        await authApi.rejectApplication(application.id, reason.trim());
      } else {
        await authApi.requestResubmission(application.id, reason.trim());
      }
      setDecisionMode(null);
      setReason('');
      await loadDetail();
      Alert.alert('Decision Saved', 'Applicant status and audit log updated.');
    } catch (err) {
      Alert.alert('Error', extractApiErrorMessage(err));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <BrandHeader
          title="Application Review"
          subtitle={application?.applicationReferenceNumber || 'Loading...'}
          onBack={() => router.back()}
        />

        {loading || !application ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="large" color={BrandColors.primaryNavy} />
          </View>
        ) : (
          <View>
            <View style={styles.card}>
              <View style={styles.badgeRow}>
                <RoleBadge role={application.applicantRole} />
                <VerificationBadge status={application.status} />
                {applicantUser ? (
                  <AccountStatusBadge status={applicantUser.accountStatus} />
                ) : null}
              </View>

              <Text style={styles.applicantName}>
                {application.personalSnapshot.fullName}
              </Text>
              <Text style={styles.subText}>
                Submitted {new Date(application.submittedAt).toLocaleString()} (Attempt #
                {application.submissionCount})
              </Text>

              {application.decisionReason ? (
                <View style={styles.reasonBox}>
                  <Text style={styles.reasonLabel}>Recorded Decision Note:</Text>
                  <Text style={styles.reasonText}>{application.decisionReason}</Text>
                </View>
              ) : null}
            </View>

            {/* Personal Details */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Personal Information</Text>
              {[
                ['Email', application.personalSnapshot.email],
                ['Phone', application.personalSnapshot.phone],
                ['Date of Birth', application.personalSnapshot.dateOfBirth],
                ['Province', application.personalSnapshot.province],
                ['District', application.personalSnapshot.district],
                ['Municipality', application.personalSnapshot.municipality],
              ].map(([k, v]) => (
                <View key={k} style={styles.infoRow}>
                  <Text style={styles.infoKey}>{k}</Text>
                  <Text style={styles.infoVal}>{v}</Text>
                </View>
              ))}
            </View>

            {/* Rescuer Organization Details */}
            {application.rescuerSnapshot?.organizationName ? (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Organization Credentials</Text>
                {[
                  ['Organization', application.rescuerSnapshot.organizationName],
                  ['Org Type', application.rescuerSnapshot.organizationType],
                  ['Designation', application.rescuerSnapshot.designation],
                  ...(application.rescuerSnapshot.employeeId
                    ? [['Employee / Rescuer ID', application.rescuerSnapshot.employeeId]]
                    : []),
                ].map(([k, v]) => (
                  <View key={k} style={styles.infoRow}>
                    <Text style={styles.infoKey}>{k}</Text>
                    <Text style={styles.infoVal}>{v}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Secure Private Documents */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                Private Identity & Verification Documents
              </Text>
              <Text style={styles.securityNote}>
                Loaded via authenticated admin endpoint (audited in auditLogs).
              </Text>
              {application.documents.map((doc) => (
                <AuthDocumentImage
                  key={doc.id}
                  uri={authApi.getAdminDocumentUrl(application.id, doc.id)}
                  label={doc.documentType.replace(/_/g, ' ').toUpperCase()}
                  mimeType={doc.mimeType}
                  originalFileName={doc.originalFileName}
                />
              ))}
            </View>

            {/* Decision Action Controls */}
            <View style={styles.actionsCard}>
              <TouchableOpacity
                style={[styles.approveBtn, processing && styles.disabled]}
                onPress={handleApprove}
                disabled={processing}
              >
                <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                <Text style={styles.btnText}>Approve Application</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.resubmitBtn, processing && styles.disabled]}
                onPress={() => {
                  setReason('');
                  setDecisionMode('resubmission');
                }}
                disabled={processing}
              >
                <Ionicons name="refresh-circle" size={18} color="#FFFFFF" />
                <Text style={styles.btnText}>Request Resubmission</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.rejectBtn, processing && styles.disabled]}
                onPress={() => {
                  setReason('');
                  setDecisionMode('reject');
                }}
                disabled={processing}
              >
                <Ionicons name="close-circle" size={18} color="#FFFFFF" />
                <Text style={styles.btnText}>Reject Application</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Reason Modal for Reject or Request Resubmission */}
      <Modal
        visible={decisionMode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDecisionMode(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {decisionMode === 'reject'
                ? 'Reject Verification Application'
                : 'Request Document Resubmission'}
            </Text>
            <Text style={styles.modalSub}>
              A clear reason is required and will be visible to the applicant and
              saved in audit logs.
            </Text>

            <TextInput
              style={styles.reasonInput}
              multiline
              numberOfLines={4}
              placeholder="Enter detailed reason (e.g. Citizenship back photo is unreadable)..."
              placeholderTextColor="#94A3B8"
              value={reason}
              onChangeText={setReason}
              textAlignVertical="top"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setDecisionMode(null)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={submitReasonDecision}
                disabled={processing}
              >
                {processing ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.btnText}>Confirm</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  loaderBox: { paddingVertical: 50, alignItems: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  applicantName: { fontSize: 19, fontWeight: '800', color: BrandColors.primaryNavy },
  subText: { fontSize: 12, color: '#64748B', marginTop: 4 },
  reasonBox: {
    marginTop: 12,
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  reasonLabel: { fontSize: 11, fontWeight: '700', color: '#B91C1C' },
  reasonText: { fontSize: 12, color: '#7F1D1D', marginTop: 2 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 8,
  },
  securityNote: { fontSize: 11, color: '#64748B', marginBottom: 12 },
  infoRow: {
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
  actionsCard: { gap: 10, marginTop: 4 },
  approveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#15803D',
    borderRadius: 12,
    paddingVertical: 14,
  },
  resubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: BrandColors.alertOrange,
    borderRadius: 12,
    paddingVertical: 14,
  },
  rejectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#DC2626',
    borderRadius: 12,
    paddingVertical: 14,
  },
  disabled: { opacity: 0.6 },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: BrandColors.primaryNavy },
  modalSub: { fontSize: 12, color: '#64748B', marginTop: 6, marginBottom: 14 },
  reasonInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    minHeight: 100,
    fontSize: 13,
    color: BrandColors.primaryNavy,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: BrandColors.primaryNavy,
    alignItems: 'center',
  },
});
