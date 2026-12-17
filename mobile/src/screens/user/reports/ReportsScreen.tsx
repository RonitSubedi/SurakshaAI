import React, { useState } from 'react';
import {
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
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DocumentUploadCard } from '@/components/cards/DocumentUploadCard';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { Dash } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useUserDashboard } from '@/context/UserDashboardContext';
import { PickedDocumentAsset } from '@/types/auth';
import { DisasterCategory, DisasterReportItem, ReportReviewStatus } from '@/types/dashboard';

const TYPES: DisasterCategory[] = [
  'Earthquake',
  'Flood',
  'Landslide',
  'Fire',
  'Heavy rainfall',
  'Storm',
  'Other',
];

function statusLabel(status: ReportReviewStatus): string {
  if (status === 'Pending') return 'Submitted';
  return status;
}

const STATUS_COLOR: Record<ReportReviewStatus, string> = {
  Pending: Dash.orange,
  'Under Review': Dash.orange,
  Verified: Dash.green,
  Rejected: Dash.red,
};

export default function ReportDisasterScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { location, reports, submitReport, refreshLocationAndWeather } = useUserDashboard();

  const isVerified = user?.verificationStatus === 'approved';
  const [step, setStep] = useState<'list' | 'form' | 'review' | 'done'>('list');
  const [disasterType, setDisasterType] = useState<DisasterCategory>('Earthquake');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState<PickedDocumentAsset | null>(null);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);
  const [saved, setSaved] = useState<DisasterReportItem | null>(null);

  const openForm = async () => {
    setError('');
    setStep('form');
    setLocating(true);
    try {
      await refreshLocationAndWeather();
    } finally {
      setLocating(false);
    }
  };

  const goToReview = () => {
    if (title.trim().length < 4) {
      setError('Add a short title for this incident.');
      return;
    }
    if (description.trim().length < 8) {
      setError('Describe what is happening in a short sentence.');
      return;
    }
    setError('');
    setStep('review');
  };

  const saveReport = () => {
    const created = submitReport({
      type: disasterType,
      title: title.trim(),
      description: description.trim(),
      location: location.label,
      latitude: location.latitude,
      longitude: location.longitude,
      locationSource: location.source === 'gps' ? 'gps' : 'area',
      image,
    });
    setSaved(created);
    setTitle('');
    setDescription('');
    setImage(null);
    setStep('done');
  };

  const locationLine =
    location.source === 'gps'
      ? `GPS location will be attached (${location.label}).`
      : locating
        ? 'Checking location permission…'
        : `GPS is not available. Your area will be used instead: ${location.label}.`;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DashboardTopBar title="Reports" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 'list' ? (
            <>
              <Text style={styles.lead}>
                Tell us what you can see. Reports stay on this phone until a review service is
                connected.
              </Text>
              {!isVerified ? (
                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Identity check needed</Text>
                  <Text style={styles.blockBody}>
                    Only verified accounts can file a report. This helps stop false emergencies.
                    You can still call 100, 101, or 102.
                  </Text>
                  <TouchableOpacity
                    style={styles.secondary}
                    onPress={() => router.push('/(user)/verification')}
                  >
                    <Text style={styles.secondaryText}>Check verification</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.primary} onPress={openForm}>
                  <Text style={styles.primaryText}>Report an emergency</Text>
                </TouchableOpacity>
              )}

              <Text style={styles.section}>Your reports</Text>
              {reports.length === 0 ? (
                <Text style={styles.empty}>No reports yet.</Text>
              ) : (
                reports.map((report) => (
                  <View key={report.id} style={styles.history}>
                    <View style={styles.historyTop}>
                      <Text style={styles.historyType}>{report.type}</Text>
                      <Text style={[styles.historyStatus, { color: STATUS_COLOR[report.reviewStatus] }]}>
                        {statusLabel(report.reviewStatus)}
                      </Text>
                    </View>
                    <Text style={styles.historyBody}>{report.description}</Text>
                    <Text style={styles.historyMeta}>
                      {report.reportedAt}
                      {report.savedLocally ? ' · Saved on this phone, not sent' : ''}
                    </Text>
                  </View>
                ))
              )}
            </>
          ) : null}

          {step === 'form' ? (
            <>
              <Text style={styles.lead}>What kind of emergency is it?</Text>
              <View style={styles.types}>
                {TYPES.map((type) => {
                  const on = disasterType === type;
                  return (
                    <TouchableOpacity
                      key={type}
                      style={[styles.typeBtn, on && styles.typeBtnOn]}
                      onPress={() => setDisasterType(type)}
                    >
                      <Text style={[styles.typeText, on && styles.typeTextOn]}>{type}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Title</Text>
              <TextInput
                style={styles.titleInput}
                placeholder="For example: Road blocked near the bridge"
                placeholderTextColor={Dash.faint}
                value={title}
                onChangeText={setTitle}
              />
              <Text style={styles.label}>What happened?</Text>
              <TextInput
                style={styles.input}
                placeholder="For example: water is entering houses near the river."
                placeholderTextColor={Dash.faint}
                multiline
                value={description}
                onChangeText={setDescription}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}

              <Text style={styles.locationNote}>{locationLine}</Text>
              <Text style={styles.locationWhy}>
                Location is used so people reviewing the report know where it is. Permission is
                asked only when you start a report.
              </Text>

              <DocumentUploadCard
                title="Photo (optional)"
                subtitle="A photo helps others understand the situation."
                value={image}
                onChange={setImage}
              />

              <TouchableOpacity style={styles.primary} onPress={goToReview}>
                <Text style={styles.primaryText}>Review report</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.textBtn} onPress={() => setStep('list')}>
                <Text style={styles.textBtnLabel}>Cancel</Text>
              </TouchableOpacity>
            </>
          ) : null}

          {step === 'review' ? (
            <>
              <Text style={styles.lead}>Check this before saving.</Text>
              <View style={styles.reviewBlock}>
                <Text style={styles.reviewLabel}>Type</Text>
                <Text style={styles.reviewValue}>{disasterType}</Text>
                <Text style={styles.reviewLabel}>Title</Text>
                <Text style={styles.reviewValue}>{title.trim()}</Text>
                <Text style={styles.reviewLabel}>Description</Text>
                <Text style={styles.reviewValue}>{description.trim()}</Text>
                <Text style={styles.reviewLabel}>Location</Text>
                <Text style={styles.reviewValue}>
                  {location.source === 'gps' ? 'GPS' : 'Area only'} · {location.label}
                </Text>
                <Text style={styles.reviewLabel}>Photo</Text>
                {image ? (
                  <Image source={{ uri: image.uri }} style={styles.preview} />
                ) : (
                  <Text style={styles.reviewValue}>None</Text>
                )}
              </View>
              <Text style={styles.locationWhy}>
                Status will be Pending. This report is saved on this phone and is not sent for
                review yet.
              </Text>
              <TouchableOpacity style={styles.primary} onPress={saveReport}>
                <Text style={styles.primaryText}>Save report</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.textBtn} onPress={() => setStep('form')}>
                <Text style={styles.textBtnLabel}>Back</Text>
              </TouchableOpacity>
            </>
          ) : null}

          {step === 'done' && saved ? (
            <>
              <Text style={styles.doneTitle}>Report saved</Text>
              <Text style={styles.lead}>
                Status: {saved.reviewStatus}. It is on this phone only and has not been sent to a
                review team.
              </Text>
              <TouchableOpacity style={styles.primary} onPress={() => setStep('list')}>
                <Text style={styles.primaryText}>Back to reports</Text>
              </TouchableOpacity>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Dash.bg },
  flex: { flex: 1 },
  scroll: { padding: 20, paddingBottom: 40 },
  lead: { fontSize: 15, lineHeight: 22, color: Dash.muted, marginBottom: 16 },
  primary: {
    minHeight: 52,
    borderRadius: 8,
    backgroundColor: Dash.text,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  secondary: {
    marginTop: 14,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Dash.surface,
  },
  secondaryText: { fontSize: 15, fontWeight: '600', color: Dash.text },
  block: { marginBottom: 8 },
  blockTitle: { fontSize: 17, fontWeight: '700', color: Dash.text },
  blockBody: { marginTop: 6, fontSize: 15, lineHeight: 22, color: Dash.muted },
  section: { marginTop: 28, marginBottom: 8, fontSize: 13, fontWeight: '600', color: Dash.muted },
  empty: { fontSize: 15, color: Dash.muted },
  history: {
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Dash.line,
  },
  historyTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  historyType: { fontSize: 15, fontWeight: '600', color: Dash.text },
  historyStatus: { fontSize: 13, fontWeight: '600' },
  historyBody: { marginTop: 4, fontSize: 14, lineHeight: 20, color: Dash.text },
  historyMeta: { marginTop: 4, fontSize: 12, color: Dash.muted },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 },
  typeBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    backgroundColor: Dash.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBtnOn: { backgroundColor: Dash.text, borderColor: Dash.text },
  typeText: { fontSize: 15, color: Dash.text },
  typeTextOn: { color: '#FFFFFF', fontWeight: '600' },
  label: { fontSize: 15, fontWeight: '600', color: Dash.text, marginBottom: 8 },
  titleInput: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    backgroundColor: Dash.surface,
    paddingHorizontal: 12,
    fontSize: 16,
    color: Dash.text,
    marginBottom: 14,
  },
  input: {
    minHeight: 110,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    backgroundColor: Dash.surface,
    padding: 12,
    fontSize: 16,
    color: Dash.text,
    textAlignVertical: 'top',
  },
  error: { marginTop: 8, color: Dash.red, fontSize: 14 },
  locationNote: { marginTop: 16, fontSize: 15, color: Dash.text, lineHeight: 21 },
  locationWhy: { marginTop: 6, marginBottom: 16, fontSize: 13, lineHeight: 19, color: Dash.muted },
  textBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textBtnLabel: { fontSize: 15, color: Dash.muted },
  reviewBlock: { marginBottom: 8 },
  reviewLabel: { marginTop: 12, fontSize: 12, fontWeight: '600', color: Dash.muted },
  reviewValue: { marginTop: 2, fontSize: 16, lineHeight: 22, color: Dash.text },
  preview: { marginTop: 8, width: 120, height: 90, borderRadius: 6, backgroundColor: Dash.line },
  doneTitle: { fontSize: 26, fontWeight: '700', color: Dash.green, marginBottom: 8 },
});
