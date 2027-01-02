import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { extractApiErrorMessage } from '@/config/api';
import { BrandColors, Dash } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useUserDashboard } from '@/context/UserDashboardContext';

export default function UserHomeDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const { alerts, location, loadingLocation, loadError, updateSafetyStatus } = useUserDashboard();
  const [updatingSafety, setUpdatingSafety] = useState(false);

  if (!user) return null;

  const firstName = user.fullName.trim().split(' ')[0] || 'there';
  const safety = user.safetyStatus || 'unknown';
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DashboardTopBar />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.hello}>Hello, {firstName}</Text>
        <Text style={styles.place} numberOfLines={2}>
          {loadingLocation ? 'Finding your location…' : location.label}
        </Text>
        {loadError ? <Text style={styles.loadError}>{loadError}</Text> : null}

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

        <Text style={styles.section}>Latest verified updates</Text>
        {latestAlerts.length === 0 ? (
          <Text style={styles.empty}>
            No active emergency alerts right now. Official notices will appear here when an
            authority publishes them. If you are in danger, call 100, 101, or 102.
          </Text>
        ) : (
          latestAlerts.map((alert) => (
            <TouchableOpacity
              key={alert.id}
              style={styles.alertRow}
              onPress={() => router.navigate('/(user)/(tabs)/alerts')}
            >
              <Text style={styles.alertType}>{alert.type}</Text>
              <Text style={styles.alertTitle}>{alert.title}</Text>
              <Text style={styles.alertMeta}>
                {alert.affectedLocation} · {alert.issuedAt}
              </Text>
            </TouchableOpacity>
          ))
        )}
        <TouchableOpacity onPress={() => router.navigate('/(user)/(tabs)/alerts')}>
          <Text style={styles.link}>All alerts</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.row}
          onPress={() => router.navigate('/(user)/emergency-contacts')}
          accessibilityLabel="Emergency contacts"
        >
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Emergency contacts</Text>
            <Text style={styles.rowSub}>Police 100 · Fire 101 · Ambulance 102 · Helpline 1234</Text>
          </View>
          <Text style={styles.link}>Open</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F4F7FB' },
  scroll: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32 },
  hello: { fontSize: 28, fontWeight: '700', color: BrandColors.primaryNavy, letterSpacing: -0.4 },
  place: { marginTop: 4, fontSize: 15, color: BrandColors.textSecondary, lineHeight: 21 },
  loadError: { marginTop: 10, fontSize: 13, lineHeight: 18, color: Dash.red },
  section: {
    marginTop: 28,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: BrandColors.primaryNavy,
  },
  safetyCopy: { fontSize: 16, color: BrandColors.primaryNavy, marginBottom: 12 },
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
  empty: { fontSize: 15, color: BrandColors.textSecondary, lineHeight: 21 },
  alertRow: {
    marginTop: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6EEF5',
    borderLeftWidth: 4,
    borderLeftColor: BrandColors.alertOrange,
  },
  alertType: { fontSize: 12, fontWeight: '700', color: BrandColors.alertOrange },
  alertTitle: { marginTop: 2, fontSize: 16, fontWeight: '700', color: BrandColors.primaryNavy },
  alertMeta: { marginTop: 2, fontSize: 13, color: BrandColors.textSecondary },
  link: { marginTop: 10, fontSize: 15, fontWeight: '700', color: BrandColors.sensorTeal },
  row: {
    marginTop: 24,
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6EEF5',
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: BrandColors.primaryNavy },
  rowSub: { marginTop: 2, fontSize: 13, color: BrandColors.textSecondary },
});
