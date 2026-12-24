import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { BrandColors, Dash } from '@/constants/theme';
import { useUserDashboard } from '@/context/UserDashboardContext';
import { DisasterAlert, DisasterCategory } from '@/types/dashboard';

const FILTERS: ('All' | DisasterCategory)[] = [
  'All',
  'Earthquake',
  'Flood',
  'Landslide',
  'Fire',
  'Heavy rainfall',
  'Storm',
  'Avalanche',
  'Other',
];

function filterLabel(item: (typeof FILTERS)[number]): string {
  return item === 'Heavy rainfall' ? 'Heavy Rainfall' : item;
}

export default function DisasterAlertsScreen() {
  const { alerts, notifications, setMapFocus, markNotificationRead, refreshAlerts } =
    useUserDashboard();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [placeQuery, setPlaceQuery] = useState('');
  const [openAlert, setOpenAlert] = useState<DisasterAlert | null>(null);
  const [mapNotice, setMapNotice] = useState<string | null>(null);

  useEffect(() => {
    void refreshAlerts().catch(() => undefined);
  }, [refreshAlerts]);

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
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{filterLabel(item)}</Text>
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
            <TouchableOpacity
              key={alert.id}
              style={styles.item}
              onPress={() => {
                setOpenAlert(alert);
                setMapNotice(null);
              }}
            >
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
            <TouchableOpacity
              key={alert.id}
              style={styles.item}
              onPress={() => {
                setOpenAlert(alert);
                setMapNotice(null);
              }}
            >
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
          Reports from people are not listed here until someone checks them.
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
      </ScrollView>

      <Modal
        visible={!!openAlert}
        animationType="slide"
        onRequestClose={() => {
          setOpenAlert(null);
          setMapNotice(null);
        }}
      >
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
                {openAlert.district}
                {'\n'}
                {openAlert.latitude.toFixed(4)}, {openAlert.longitude.toFixed(4)}
                {openAlert.radiusKm ? ` · ${openAlert.radiusKm} km radius` : ''}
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
                  setMapNotice(
                    `Map is not available yet. Location saved for later: ${openAlert.affectedLocation} (${openAlert.latitude.toFixed(4)}, ${openAlert.longitude.toFixed(4)}).`
                  );
                }}
              >
                <Text style={styles.primaryText}>Show on map</Text>
              </TouchableOpacity>
              {mapNotice ? <Text style={styles.empty}>{mapNotice}</Text> : null}
              <TouchableOpacity
                style={styles.textBtn}
                onPress={() => {
                  setOpenAlert(null);
                  setMapNotice(null);
                }}
              >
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
  safe: { flex: 1, backgroundColor: '#F4F7FB' },
  scroll: { padding: 20, paddingBottom: 36 },
  lead: { fontSize: 15, lineHeight: 22, color: BrandColors.textSecondary },
  search: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Dash.line,
    borderRadius: 8,
    backgroundColor: Dash.surface,
    paddingHorizontal: 12,
    fontSize: 15,
    color: BrandColors.primaryNavy,
    marginBottom: 10,
  },
  section: {
    marginTop: 26,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: BrandColors.primaryNavy,
  },
  empty: { fontSize: 15, lineHeight: 22, color: BrandColors.textSecondary },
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
  chipOn: { backgroundColor: BrandColors.primaryNavy, borderColor: BrandColors.primaryNavy },
  chipText: { fontSize: 14, color: BrandColors.primaryNavy, fontWeight: '600' },
  chipTextOn: { color: '#FFFFFF', fontWeight: '700' },
  item: {
    marginTop: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6EEF5',
    borderLeftWidth: 4,
    borderLeftColor: BrandColors.alertOrange,
  },
  itemType: { fontSize: 12, fontWeight: '700', color: BrandColors.alertOrange },
  itemTitle: { marginTop: 2, fontSize: 16, fontWeight: '700', color: BrandColors.primaryNavy },
  itemMeta: { marginTop: 4, fontSize: 13, lineHeight: 18, color: BrandColors.textSecondary },
  link: { marginTop: 12, fontSize: 15, fontWeight: '700', color: BrandColors.sensorTeal },
  detailTitle: { marginTop: 8, fontSize: 24, fontWeight: '700', color: BrandColors.primaryNavy },
  detailMeta: { marginTop: 8, fontSize: 14, lineHeight: 20, color: BrandColors.textSecondary },
  detailBody: { marginTop: 16, fontSize: 16, lineHeight: 23, color: BrandColors.primaryNavy },
  instruction: { fontSize: 16, lineHeight: 23, color: BrandColors.primaryNavy, marginBottom: 8 },
  primary: {
    marginTop: 20,
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: BrandColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  textBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
