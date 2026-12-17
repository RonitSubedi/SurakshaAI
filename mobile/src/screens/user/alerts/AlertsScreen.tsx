import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Href, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { Dash } from '@/constants/theme';
import { useUserDashboard } from '@/context/UserDashboardContext';
import { DisasterAlert, DisasterCategory } from '@/types/dashboard';

const FILTERS: ('All' | DisasterCategory)[] = [
  'All',
  'Earthquake',
  'Flood',
  'Landslide',
  'Fire',
  'Other',
];

export default function DisasterAlertsScreen() {
  const router = useRouter();
  const { alerts, notifications, setMapFocus, markNotificationRead } = useUserDashboard();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [placeQuery, setPlaceQuery] = useState('');
  const [openAlert, setOpenAlert] = useState<DisasterAlert | null>(null);

  const official = useMemo(() => {
    const place = placeQuery.trim().toLowerCase();
    return alerts
      .filter((alert) => (filter === 'All' ? true : alert.type === filter))
      .filter((alert) =>
        place
          ? `${alert.affectedLocation} ${alert.district}`.toLowerCase().includes(place)
          : true
      )
      .slice()
      .sort((a, b) => {
        const rank = { Critical: 0, High: 1, Medium: 2, Low: 3 };
        return rank[a.severity] - rank[b.severity];
      });
  }, [alerts, filter, placeQuery]);

  const activeAlerts = official.filter((alert) => alert.status !== 'Resolved');
  const previousAlerts = official.filter((alert) => alert.status === 'Resolved');

  const statusLabel = (alert: DisasterAlert) => {
    if (alert.status === 'Resolved') return 'Resolved';
    if (alert.status === 'Monitoring') return 'Under review';
    return 'Verified';
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DashboardTopBar title="Alerts" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.lead}>
          Official alerts appear here after an authority publishes them. Nothing is shown until
          that happens.
        </Text>

        <Text style={styles.section}>Active alerts</Text>
        {alerts.length > 0 ? (
          <>
            <TextInput
              style={styles.search}
              placeholder="Filter by place"
              placeholderTextColor={Dash.faint}
              value={placeQuery}
              onChangeText={setPlaceQuery}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              {FILTERS.map((item) => {
                const on = filter === item;
                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() => setFilter(item)}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        ) : null}
        {activeAlerts.length === 0 ? (
          <Text style={styles.empty}>
            No active official alerts. Verified warnings will be listed here with the place, severity, and time.
          </Text>
        ) : (
          activeAlerts.map((alert) => (
            <TouchableOpacity key={alert.id} style={styles.item} onPress={() => setOpenAlert(alert)}>
              <Text style={styles.itemType}>
                {alert.type} · {alert.severity} · {statusLabel(alert)}
              </Text>
              <Text style={styles.itemTitle}>{alert.title}</Text>
              <Text style={styles.itemMeta}>
                {alert.affectedLocation}
                {'\n'}
                {alert.issuedAt}
              </Text>
            </TouchableOpacity>
          ))
        )}

        <Text style={styles.section}>Previous alerts</Text>
        {previousAlerts.length === 0 ? (
          <Text style={styles.empty}>No previous alerts.</Text>
        ) : (
          previousAlerts.map((alert) => (
            <TouchableOpacity key={alert.id} style={styles.item} onPress={() => setOpenAlert(alert)}>
              <Text style={styles.itemType}>
                {alert.type} · {statusLabel(alert)}
              </Text>
              <Text style={styles.itemTitle}>{alert.title}</Text>
              <Text style={styles.itemMeta}>
                {alert.affectedLocation}
                {'\n'}
                {alert.issuedAt}
              </Text>
            </TouchableOpacity>
          ))
        )}

        <Text style={styles.section}>Not checked</Text>
        <Text style={styles.empty}>
          Reports from people are not listed here until someone checks them. Your own reports are
          on the Reports page.
        </Text>

        <Text style={styles.section}>Notification history</Text>
        {notifications.length === 0 ? (
          <Text style={styles.empty}>No notifications yet.</Text>
        ) : (
          notifications.slice(0, 8).map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.item}
              onPress={() => {
                markNotificationRead(item.id);
                if (item.targetRoute) {
                  router.push(item.targetRoute as Href);
                }
              }}
            >
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.itemMeta}>
                {item.body}
                {'\n'}
                {item.timestamp}
                {item.read ? '' : ' · New'}
              </Text>
            </TouchableOpacity>
          ))
        )}
        <TouchableOpacity onPress={() => router.navigate('/(user)/notifications')}>
          <Text style={styles.link}>Open all notifications</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={!!openAlert} animationType="slide" onRequestClose={() => setOpenAlert(null)}>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          {openAlert ? (
            <ScrollView contentContainerStyle={styles.scroll}>
              <Text style={styles.itemType}>
                {openAlert.type} · {openAlert.severity}
              </Text>
              <Text style={styles.detailTitle}>{openAlert.title}</Text>
              <Text style={styles.detailMeta}>
                {openAlert.affectedLocation}
                {'\n'}
                {openAlert.issuedAt}
                {openAlert.approvedBy ? `\nIssued by ${openAlert.approvedBy}` : ''}
              </Text>
              <Text style={styles.detailBody}>{openAlert.description}</Text>
              <Text style={styles.section}>What to do</Text>
              {openAlert.safetyInstructions.length === 0 ? (
                <Text style={styles.empty}>No instructions were included with this alert.</Text>
              ) : (
                openAlert.safetyInstructions.map((line) => (
                  <Text key={line} style={styles.instruction}>
                    {line}
                  </Text>
                ))
              )}
              <TouchableOpacity
                style={styles.primary}
                onPress={() => {
                  setMapFocus({ kind: 'alert', id: openAlert.id });
                  setOpenAlert(null);
                  router.navigate('/(user)/map');
                }}
              >
                <Text style={styles.primaryText}>Show on map</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.textBtn} onPress={() => setOpenAlert(null)}>
                <Text style={styles.link}>Close</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Dash.bg },
  scroll: { padding: 20, paddingBottom: 36 },
  lead: { fontSize: 15, lineHeight: 22, color: Dash.muted },
  search: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Dash.line,
    borderRadius: 8,
    backgroundColor: Dash.surface,
    paddingHorizontal: 12,
    fontSize: 15,
    color: Dash.text,
    marginBottom: 10,
  },
  section: {
    marginTop: 26,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: '600',
    color: Dash.muted,
  },
  empty: { fontSize: 15, lineHeight: 22, color: Dash.text },
  filters: { gap: 8, paddingBottom: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    backgroundColor: Dash.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: Dash.text, borderColor: Dash.text },
  chipText: { fontSize: 14, color: Dash.text },
  chipTextOn: { color: '#FFFFFF', fontWeight: '600' },
  item: {
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Dash.line,
  },
  itemType: { fontSize: 12, fontWeight: '600', color: Dash.orange },
  itemTitle: { marginTop: 2, fontSize: 16, fontWeight: '600', color: Dash.text },
  itemMeta: { marginTop: 4, fontSize: 13, lineHeight: 18, color: Dash.muted },
  link: { marginTop: 12, fontSize: 15, fontWeight: '600', color: Dash.text },
  detailTitle: { marginTop: 8, fontSize: 24, fontWeight: '700', color: Dash.text },
  detailMeta: { marginTop: 8, fontSize: 14, lineHeight: 20, color: Dash.muted },
  detailBody: { marginTop: 16, fontSize: 16, lineHeight: 23, color: Dash.text },
  instruction: { fontSize: 16, lineHeight: 23, color: Dash.text, marginBottom: 8 },
  primary: {
    marginTop: 20,
    minHeight: 52,
    borderRadius: 8,
    backgroundColor: Dash.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  textBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
