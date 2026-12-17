import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthDocumentImage } from '@/components/common/AuthDocumentImage';
import { DocumentUploadCard } from '@/components/cards/DocumentUploadCard';
import { VerificationBadge } from '@/components/common/StatusBadge';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { extractApiErrorMessage } from '@/config/api';
import { BrandColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { PickedDocumentAsset, VerificationApplicationDTO } from '@/types/auth';

export default function CitizenshipVerificationScreen() {
  const router = useRouter();
  const { user, refreshProfile } = useAuth();

  const [application, setApplication] =
    useState<VerificationApplicationDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [citizenshipFront, setCitizenshipFront] =
    useState<PickedDocumentAsset | null>(null);
  const [citizenshipBack, setCitizenshipBack] =
    useState<PickedDocumentAsset | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    authApi
      .getVerificationStatus()
      .then((res) => {
        if (active) setApplication(res.application);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;

  const status = user.verificationStatus;
  const isApproved = status === 'approved';
  const adminNote =
    user.rejectionReason || user.resubmissionNote || application?.decisionReason;

  const handleSubmitDocuments = async () => {
    if (!citizenshipFront && !citizenshipBack) {
      Alert.alert(
        'Select Document',
        'Attach at least one citizenship photograph to submit.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.resubmitDocuments({
        citizenshipFront,
        citizenshipBack,
      });
      setApplication(res.application);
      setCitizenshipFront(null);
      setCitizenshipBack(null);
      await refreshProfile();
      Alert.alert(
        'Documents Submitted',
        'Your citizenship photographs have been uploaded for administrator review.'
      );
    } catch (err) {
      Alert.alert('Upload Failed', extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <DashboardTopBar title="Citizenship Verification" showBack />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.statusCard}>
          <View style={styles.topRow}>
            <Text style={styles.statusHeading}>Verification Status</Text>
            <VerificationBadge status={status} />
          </View>

          <Text style={styles.statusSub}>
            {isApproved
              ? 'Your Nepalese citizenship documents have been verified by an administrator.'
              : status === 'pending'
                ? 'Your submitted documents are pending review by an authorized administrator.'
                : 'Your application requires updated citizenship photographs before verified features unlock.'}
          </Text>

          <Text style={styles.refText}>
            Reference: {user.applicationReferenceNumber || '—'}
          </Text>

          {adminNote ? (
            <View style={styles.reasonBox}>
              <Text style={styles.reasonTitle}>Administrator Note:</Text>
              <Text style={styles.reasonText}>{adminNote}</Text>
            </View>
          ) : null}
        </View>

        {/* Access Guarantee for Unverified Users */}
        <View style={styles.accessCard}>
          <Ionicons name="information-circle" size={18} color="#0369A1" />
          <Text style={styles.accessText}>
            Only administrators can approve or reject verification documents.
            Public disaster alerts and emergency contacts remain open even before
            verification.
          </Text>
        </View>

        <View style={styles.quickLinks}>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => router.push('/(user)/alerts')}
          >
            <Text style={styles.quickBtnText}>Open Public Alerts</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => router.push('/(user)/emergency-contacts')}
          >
            <Text style={styles.quickBtnText}>Emergency Contacts</Text>
          </TouchableOpacity>
        </View>

        {/* Upload / Resubmit Form when not yet approved */}
        {!isApproved ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Upload / Replace Citizenship Documents
            </Text>
            <DocumentUploadCard
              title="Nepalese Citizenship (Front Image)"
              subtitle="Clear front-side photograph (JPEG/PNG/WEBP, max 5 MB)"
              value={citizenshipFront}
              onChange={setCitizenshipFront}
            />
            <DocumentUploadCard
              title="Nepalese Citizenship (Back Image)"
              subtitle="Clear back-side photograph (JPEG/PNG/WEBP, max 5 MB)"
              value={citizenshipBack}
              onChange={setCitizenshipBack}
            />
            <TouchableOpacity
              style={[styles.submitBtn, submitting && styles.disabled]}
              onPress={handleSubmitDocuments}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>
                  Submit Documents for Verification
                </Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Private Submitted Documents Preview */}
        {loading ? (
          <ActivityIndicator color={BrandColors.sensorTeal} />
        ) : application && application.documents.length > 0 ? (
          <View style={styles.card}>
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
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  scrollContent: { padding: 18, paddingBottom: 40 },
  statusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusHeading: { fontSize: 16, fontWeight: '800', color: BrandColors.primaryNavy },
  statusSub: { fontSize: 12, color: '#475569', lineHeight: 18 },
  refText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.sensorTeal,
    marginTop: 10,
  },
  reasonBox: {
    marginTop: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
  },
  reasonTitle: { fontSize: 11, fontWeight: '800', color: '#B91C1C' },
  reasonText: { fontSize: 12, color: '#7F1D1D', marginTop: 2 },
  accessCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  accessText: { flex: 1, fontSize: 11, color: '#0369A1', lineHeight: 16 },
  quickLinks: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  quickBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  quickBtnText: { fontSize: 12, fontWeight: '700', color: BrandColors.primaryNavy },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 12,
  },
  submitBtn: {
    backgroundColor: BrandColors.primaryNavy,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  disabled: { opacity: 0.6 },
  submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
