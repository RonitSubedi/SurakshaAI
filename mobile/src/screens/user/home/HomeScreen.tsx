import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { extractApiErrorMessage } from '@/config/api';
import { Dash } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useUserDashboard } from '@/context/UserDashboardContext';
import { VerificationStatus } from '@/types/auth';

function verificationLine(status: VerificationStatus): string | null {
  if (status === 'approved') return null;
  if (status === 'pending') return 'Identity check is still pending.';
  if (status === 'rejected') return 'Identity check was rejected.';
  return 'Your identity is not verified yet.';
}

export default function UserHomeDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    alerts,
    location,
    loadingLocation,
    activeSos,
    updateSafetyStatus,
    submitSosPreview,
    clearSosPreview,
  } = useUserDashboard();

  const [updatingSafety, setUpdatingSafety] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [sosNote, setSosNote] = useState<string | null>(null);

  if (!user) return null;

  const firstName = user.fullName.trim().split(' ')[0] || 'there';
  const safety = user.safetyStatus || 'unknown';
  const verifyNote = verificationLine(user.verificationStatus);
  const latestAlerts = alerts.filter((item) => item.status !== 'Resolved').slice(0, 2);

  const safetyCopy =
    safety === 'safe'
      ? 'You marked yourself safe.'
      : safety === 'not_safe'
        ? 'You marked that you need help.'
        : 'You have not set your status.';

  const handleSafety = async (next: 'safe' | 'not_safe') => {
    setUpdatingSafety(true);
    try {
      await updateSafetyStatus(next, location.label);
    } catch (err) {
      Alert.alert('Could not save', extractApiErrorMessage(err));
    } finally {
      setUpdatingSafety(false);
    }
  };

  const confirmSos = () => {
    submitSosPreview({
      emergencyType: 'Other',
      description: 'Help needed. Location saved with this request.',
    });
    setSosOpen(false);
    setSosNote(
      'Saved on this phone. It has not been sent to a rescue team. Call 100, 101, or 102 if you need help now.'
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DashboardTopBar />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.hello}>Hello, {firstName}</Text>
        <Text style={styles.place} numberOfLines={2}>
          {loadingLocation ? 'Finding your location…' : location.label}
        </Text>

        <View style={styles.quickGrid}>
          {[
            ['Report an incident', '/(user)/report'],
            ['Emergency contacts', '/(user)/emergency-contacts'],
            ['View map', '/(user)/map'],
          ].map(([label, route]) => (
            <TouchableOpacity
              key={label}
              style={styles.quickItem}
              onPress={() => router.navigate(route as '/(user)/map')}
            >
              <Text style={styles.quickLabel}>{label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.quickItem} onPress={() => setSosOpen(true)}>
            <Text style={[styles.quickLabel, styles.quickSos]}>SOS</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.section}>Your status</Text>
        <Text style={styles.safetyCopy}>{safetyCopy}</Text>
        <View style={styles.statusRow}>
          <TouchableOpacity
            style={[styles.statusBtn, safety === 'safe' && styles.statusSafeOn]}
            onPress={() => handleSafety('safe')}
            disabled={updatingSafety}
            accessibilityLabel="I am safe"
          >
            {updatingSafety ? (
              <ActivityIndicator color={Dash.green} />
            ) : (
              <Text style={[styles.statusLabel, safety === 'safe' && styles.statusLabelOn]}>
                I am safe
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.statusBtn, safety === 'not_safe' && styles.statusHelpOn]}
            onPress={() => handleSafety('not_safe')}
            disabled={updatingSafety}
            accessibilityLabel="I need help"
          >
            <Text style={[styles.statusHelpLabel, safety === 'not_safe' && styles.statusLabelOn]}>
              I need help
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.sos}
          onPress={() => setSosOpen(true)}
          activeOpacity={0.85}
          accessibilityLabel="SOS"
        >
          <Text style={styles.sosLabel}>SOS</Text>
        </TouchableOpacity>
        <Text style={styles.sosExplain}>
          SOS saves a help request with your location. You will be asked to confirm. This app
          cannot send it to a rescue team yet, so call 100, 101, or 102 if you are in danger.
        </Text>

        {activeSos ? (
          <View style={styles.note}>
            <Text style={styles.noteTitle}>SOS saved on this phone</Text>
            <Text style={styles.noteBody}>
              {activeSos.emergencyType} · {activeSos.createdAt}. Not sent to a rescue team.
            </Text>
            <TouchableOpacity onPress={clearSosPreview}>
              <Text style={styles.noteLink}>Remove saved SOS</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {sosNote ? <Text style={styles.sosResult}>{sosNote}</Text> : null}

        <TouchableOpacity
          style={styles.row}
          onPress={() => router.navigate('/(user)/report')}
          accessibilityLabel="Report an emergency"
        >
          <Ionicons name="megaphone-outline" size={22} color={Dash.text} />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Report an emergency</Text>
            <Text style={styles.rowSub}>Earthquake, flood, landslide, fire, or other</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>

        <Text style={styles.section}>What to watch for</Text>
        <Text style={styles.empty}>
          Earthquake: drop, cover, and hold. Flood or heavy rain: move away from rivers. Landslide:
          leave steep slopes. Fire: get outside and call 101. Storm or avalanche: stay indoors and
          away from windows and ridgelines.
        </Text>

        <Text style={styles.section}>Latest verified updates</Text>
        {latestAlerts.length === 0 ? (
          <Text style={styles.empty}>
            No active emergency alerts right now. Official notices will appear here when an
            authority publishes them. If you are in danger, use SOS or call 100.
          </Text>
        ) : (
          latestAlerts.map((alert) => (
            <TouchableOpacity
              key={alert.id}
              style={styles.alertRow}
              onPress={() => router.navigate('/(user)/alerts')}
            >
              <Text style={styles.alertType}>{alert.type}</Text>
              <Text style={styles.alertTitle}>{alert.title}</Text>
              <Text style={styles.alertMeta}>
                {alert.affectedLocation} · {alert.issuedAt}
              </Text>
            </TouchableOpacity>
          ))
        )}
        <TouchableOpacity onPress={() => router.navigate('/(user)/alerts')}>
          <Text style={styles.link}>All alerts</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => router.navigate('/(user)/emergency-contacts')}
          accessibilityLabel="Emergency contacts"
        >
          <Ionicons name="call-outline" size={22} color={Dash.text} />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Emergency contacts</Text>
            <Text style={styles.rowSub}>Police 100 · Fire 101 · Ambulance 102</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>

        {verifyNote ? (
          <TouchableOpacity onPress={() => router.navigate('/(user)/verification')}>
            <Text style={styles.verify}>{verifyNote} Tap to review.</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      <Modal visible={sosOpen} transparent animationType="fade" onRequestClose={() => setSosOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Send SOS?</Text>
            <Text style={styles.modalBody}>
              This saves your help request and location on this phone. It will not be delivered to
              a rescue team, because that service is not connected yet.
            </Text>
            <Text style={styles.modalBody}>If you need help now, call emergency services.</Text>
            <TouchableOpacity style={styles.callBtn} onPress={() => Linking.openURL('tel:100')}>
              <Text style={styles.callBtnText}>Call 100</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sos} onPress={confirmSos}>
              <Text style={styles.sosLabel}>Save SOS on this phone</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setSosOpen(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Dash.bg },
  scroll: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  hello: { fontSize: 28, fontWeight: '700', color: Dash.text, letterSpacing: -0.4 },
  place: { marginTop: 4, fontSize: 15, color: Dash.muted, lineHeight: 21 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  quickItem: {
    width: '48%',
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: Dash.surface,
    borderWidth: 1,
    borderColor: Dash.line,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  quickLabel: { fontSize: 14, fontWeight: '600', color: '#1D4ED8', textAlign: 'center' },
  quickSos: { color: Dash.red },
  section: {
    marginTop: 28,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: '600',
    color: Dash.muted,
  },
  safetyCopy: { fontSize: 16, color: Dash.text, marginBottom: 12 },
  statusRow: { flexDirection: 'row', gap: 10 },
  statusBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    backgroundColor: Dash.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  statusSafeOn: { backgroundColor: Dash.green, borderColor: Dash.green },
  statusHelpOn: { backgroundColor: Dash.red, borderColor: Dash.red },
  statusLabel: { fontSize: 16, fontWeight: '600', color: Dash.green },
  statusHelpLabel: { fontSize: 16, fontWeight: '600', color: Dash.red },
  statusLabelOn: { color: '#FFFFFF' },
  sos: {
    marginTop: 28,
    minHeight: 64,
    borderRadius: 8,
    backgroundColor: Dash.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosLabel: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', letterSpacing: 0.4 },
  sosExplain: { marginTop: 10, fontSize: 14, lineHeight: 20, color: Dash.muted },
  sosResult: { marginTop: 12, fontSize: 14, lineHeight: 20, color: Dash.text },
  note: {
    marginTop: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Dash.line,
  },
  noteTitle: { fontSize: 15, fontWeight: '600', color: Dash.text },
  noteBody: { marginTop: 4, fontSize: 14, color: Dash.muted, lineHeight: 20 },
  noteLink: { marginTop: 8, fontSize: 14, fontWeight: '600', color: Dash.red },
  row: {
    marginTop: 22,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Dash.line,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '600', color: Dash.text },
  rowSub: { marginTop: 2, fontSize: 13, color: Dash.muted },
  empty: { fontSize: 15, color: Dash.muted, lineHeight: 21 },
  alertRow: { paddingVertical: 10 },
  alertType: { fontSize: 12, fontWeight: '600', color: Dash.orange },
  alertTitle: { marginTop: 2, fontSize: 16, fontWeight: '600', color: Dash.text },
  alertMeta: { marginTop: 2, fontSize: 13, color: Dash.muted },
  link: { marginTop: 6, fontSize: 15, fontWeight: '600', color: Dash.text },
  verify: { marginTop: 24, fontSize: 14, lineHeight: 20, color: Dash.orange },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Dash.surface,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 28,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  modalTitle: { fontSize: 22, fontWeight: '700', color: Dash.text },
  modalBody: { marginTop: 10, fontSize: 15, lineHeight: 22, color: Dash.muted },
  callBtn: {
    marginTop: 18,
    minHeight: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBtnText: { fontSize: 16, fontWeight: '600', color: Dash.text },
  cancelBtn: { marginTop: 8, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 16, color: Dash.muted },
});
