import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlobalInteractiveMap } from '@/components/maps/GlobalInteractiveMap';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { Dash } from '@/constants/theme';
import { useUserDashboard } from '@/context/UserDashboardContext';
import { MapMarkerItem } from '@/types/map';

export default function LiveDisasterMapScreen() {
  const router = useRouter();
  const {
    alerts,
    shelters,
    emergencyServices,
    reports,
    location,
    loadingLocation,
    refreshLocationAndWeather,
    mapFocus,
    calculateDistanceKm,
  } = useUserDashboard();

  const disasterMarkers: MapMarkerItem[] = useMemo(() => {
    const official: MapMarkerItem[] = alerts.map((alert) => ({
      id: alert.id,
      kind: 'disaster',
      title: alert.title,
      subtitle: `${alert.affectedLocation} · ${alert.issuedAt}`,
      description: alert.description,
      coordinates: [alert.longitude, alert.latitude],
      severity: alert.severity,
      category: alert.type,
      radiusKm: alert.radiusKm,
      issuedAt: alert.issuedAt,
      approvedBy: alert.approvedBy,
      isSampleData: false,
    }));

    const ownReports: MapMarkerItem[] = reports
      .filter((report) => typeof report.latitude === 'number' && typeof report.longitude === 'number')
      .map((report) => ({
        id: report.id,
        kind: 'disaster' as const,
        title: report.title,
        subtitle: `${report.location} · Not checked`,
        description: report.description,
        coordinates: [report.longitude as number, report.latitude as number],
        category: report.type,
        issuedAt: report.reportedAt,
        isSampleData: false,
      }));

    return [...official, ...ownReports];
  }, [alerts, reports]);

  const rescuerAndServiceMarkers: MapMarkerItem[] = useMemo(
    () =>
      emergencyServices.map((srv) => ({
        id: srv.id,
        kind: 'service',
        title: srv.name,
        subtitle: `${srv.category} · ${srv.district}`,
        description: 'Emergency service.',
        coordinates: [srv.longitude, srv.latitude],
        category: srv.category,
        isSampleData: false,
      })),
    [emergencyServices]
  );

  const shelterMarkers: MapMarkerItem[] = useMemo(
    () =>
      shelters.map((shelter) => ({
        id: shelter.id,
        kind: 'shelter',
        title: shelter.name,
        subtitle: shelter.address,
        description: shelter.contactNote,
        coordinates: [shelter.longitude, shelter.latitude],
        category: 'Shelter',
        facilities: shelter.facilities,
        capacity: shelter.capacity,
        approvedBy: shelter.confirmedBy,
        isSampleData: false,
      })),
    [shelters]
  );

  const legend = [
    { color: '#2563EB', label: 'You' },
    { color: Dash.orange, label: 'Report, not checked' },
    { color: Dash.red, label: 'Official alert' },
    { color: Dash.green, label: 'Safe place' },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DashboardTopBar title="Map" />
      <View style={styles.legend}>
        {legend.map((item) => (
          <View key={item.label} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: item.color }]} />
            <Text style={styles.legendText}>{item.label}</Text>
          </View>
        ))}
      </View>
      {alerts.length === 0 && shelters.length === 0 ? (
        <Text style={styles.hint}>
          Official alerts and approved safe places will show here when an authority publishes them.
          Your own reports appear after you attach a location.
        </Text>
      ) : null}
      <GlobalInteractiveMap
        disasterMarkers={disasterMarkers}
        rescuerAndServiceMarkers={rescuerAndServiceMarkers}
        shelterMarkers={shelterMarkers}
        userCoordinates={[location.longitude, location.latitude]}
        userLocationLabel={
          location.source === 'gps' ? 'Your location' : location.label
        }
        loadingLocation={loadingLocation}
        onRefreshLocation={() => {
          void refreshLocationAndWeather();
        }}
        focusMarkerId={mapFocus?.id || null}
        calculateDistanceKm={calculateDistanceKm}
        onMarkerAction={(marker) => {
          if (marker.kind === 'disaster' && marker.severity) {
            router.push('/(user)/alerts');
          } else if (marker.kind === 'disaster') {
            router.push('/(user)/report');
          } else if (marker.kind === 'shelter') {
            router.push('/(user)/safe-locations');
          } else if (marker.kind === 'service') {
            router.push('/(user)/emergency-contacts');
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Dash.surface },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: Dash.surface,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, color: Dash.muted },
  hint: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    fontSize: 13,
    lineHeight: 18,
    color: Dash.muted,
    backgroundColor: Dash.surface,
  },
});
