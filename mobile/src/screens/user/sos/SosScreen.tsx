import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { extractApiErrorMessage } from '@/config/api';
import { Dash } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useUserDashboard } from '@/context/UserDashboardContext';

export default function SosEmergencyScreen() {
  const { user } = useAuth();
  const {
    location,
    activeSos,
    updateSafetyStatus,
    submitSosPreview,
    clearSosPreview,
  } = useUserDashboard();
  const [savingSafety, setSavingSafety] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  if (!user) return null;

  const safety = user.safetyStatus || 'unknown';

  const handleSafety = async (status: 'safe' | 'not_safe') => {
    setSavingSafety(true);
    try {
      await updateSafetyStatus(status, location.label);
    } catch (err) {
      Alert.alert('Could not save', extractApiErrorMessage(err));
    } finally {
      setSavingSafety(false);
    }
  };

  const confirmSos = () => {
    Alert.alert(
      'Save SOS on this phone?',
      'This does not send your location to a rescue team. Call 100, 101, or 102 if you need help now.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save SOS',
          style: 'destructive',
          onPress: () => {
            submitSosPreview({
              emergencyType: 'Other',
              description: 'Help needed. Location saved with this request.',
            });
            setResult('Saved on this phone. Not sent to a rescue team.');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DashboardTopBar title="SOS" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.lead}>
          Use SOS only if you need emergency help. You will confirm before anything is saved.
          Calling still works if this app cannot reach a rescue team.
        </Text>

        <TouchableOpacity style={styles.sos} onPress={confirmSos}>
          <Text style={styles.sosText}>SOS</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.call} onPress={() => Linking.openURL('tel:100')}>
          <Text style={styles.callText}>Call 100</Text>
        </TouchableOpacity>
        <View style={styles.callRow}>
          <TouchableOpacity style={styles.callHalf} onPress={() => Linking.openURL('tel:101')}>
            <Text style={styles.callHalfText}>Fire 101</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.callHalf} onPress={() => Linking.openURL('tel:102')}>
            <Text style={styles.callHalfText}>Ambulance 102</Text>
          </TouchableOpacity>
        </View>

        {result ? <Text style={styles.result}>{result}</Text> : null}

        {activeSos ? (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>Saved on this phone</Text>
            <Text style={styles.blockBody}>
              {activeSos.createdAt}. Location: {activeSos.locationText}. This request has not been
              sent.
            </Text>
            <TouchableOpacity onPress={clearSosPreview}>
              <Text style={styles.remove}>Remove</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <Text style={styles.section}>Your status</Text>
        <Text style={styles.blockBody}>
          {safety === 'safe'
            ? 'You marked yourself safe.'
            : safety === 'not_safe'
              ? 'You marked that you need help.'
              : 'You have not set your status.'}
        </Text>
        <View style={styles.statusRow}>
          <TouchableOpacity
            style={[styles.statusBtn, safety === 'safe' && styles.safeOn]}
            onPress={() => handleSafety('safe')}
            disabled={savingSafety}
          >
            {savingSafety ? (
              <ActivityIndicator color={Dash.green} />
            ) : (
              <Text style={[styles.safeLabel, safety === 'safe' && styles.onLabel]}>I am safe</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.statusBtn, safety === 'not_safe' && styles.helpOn]}
            onPress={() => handleSafety('not_safe')}
            disabled={savingSafety}
          >
            <Text style={[styles.helpLabel, safety === 'not_safe' && styles.onLabel]}>
              I need help
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.meta}>Location used with your status: {location.label}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Dash.bg },
  scroll: { padding: 20, paddingBottom: 40 },
  lead: { fontSize: 15, lineHeight: 22, color: Dash.muted },
  sos: {
    marginTop: 24,
    minHeight: 64,
    borderRadius: 8,
    backgroundColor: Dash.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosText: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  call: {
    marginTop: 12,
    minHeight: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    backgroundColor: Dash.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callText: { fontSize: 16, fontWeight: '600', color: Dash.text },
  callRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  callHalf: {
    flex: 1,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    backgroundColor: Dash.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callHalfText: { fontSize: 15, fontWeight: '600', color: Dash.text },
  result: { marginTop: 16, fontSize: 15, lineHeight: 21, color: Dash.text },
  block: { marginTop: 20 },
  blockTitle: { fontSize: 16, fontWeight: '600', color: Dash.text },
  blockBody: { marginTop: 4, fontSize: 15, lineHeight: 21, color: Dash.muted },
  remove: { marginTop: 8, fontSize: 15, fontWeight: '600', color: Dash.red },
  section: { marginTop: 28, fontSize: 13, fontWeight: '600', color: Dash.muted },
  statusRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  statusBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    backgroundColor: Dash.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safeOn: { backgroundColor: Dash.green, borderColor: Dash.green },
  helpOn: { backgroundColor: Dash.red, borderColor: Dash.red },
  safeLabel: { fontSize: 16, fontWeight: '600', color: Dash.green },
  helpLabel: { fontSize: 16, fontWeight: '600', color: Dash.red },
  onLabel: { color: '#FFFFFF' },
  meta: { marginTop: 12, fontSize: 13, color: Dash.muted },
});
