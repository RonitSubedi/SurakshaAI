import React, { useMemo } from 'react';
import {
  Linking,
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
import { Dash, BrandColors } from '@/constants/theme';
import { useUserDashboard } from '@/context/UserDashboardContext';

export default function SafeLocationsScreen() {
  const router = useRouter();
  const { shelters, calculateDistanceKm, setMapFocus } = useUserDashboard();

  const sortedShelters = useMemo(() => {
    return [...shelters]
      .map((s) => ({
        ...s,
        distanceKm: calculateDistanceKm(s.latitude, s.longitude),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [shelters, calculateDistanceKm]);

  const openDirections = (lat: number, lng: number, name: string) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&destination_place_id=${encodeURIComponent(name)}`;
    Linking.openURL(url).catch(() => undefined);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <DashboardTopBar title="Safe Locations" showBack />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.intro}>
          Only safe places approved by an authority are listed here.
        </Text>

        {sortedShelters.length === 0 ? (
          <Text style={styles.empty}>
            No approved safe places yet. They will appear when an authority publishes them.
          </Text>
        ) : null}

        {sortedShelters.map((shelter) => (
          <View key={shelter.id} style={styles.card}>
            <View style={styles.topRow}>
              <View style={styles.confirmedPill}>
                <Ionicons name="checkmark-circle" size={13} color="#15803D" />
                <Text style={styles.confirmedText}>{shelter.confirmedBy}</Text>
              </View>
              <Text style={styles.distanceBadge}>{shelter.distanceKm} km</Text>
            </View>

            <Text style={styles.name}>{shelter.name}</Text>
            <Text style={styles.address}>📍 {shelter.address}</Text>
            <Text style={styles.capacity}>
              Estimated Capacity: {shelter.capacity} persons • {shelter.contactNote}
            </Text>

            <View style={styles.facilitiesRow}>
              {shelter.facilities.map((fac) => (
                <View key={fac} style={styles.facilityChip}>
                  <Text style={styles.facilityText}>{fac}</Text>
                </View>
              ))}
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.mapBtn}
                onPress={() => {
                  setMapFocus({ kind: 'shelter', id: shelter.id });
                  router.push('/(user)/map');
                }}
              >
                <Ionicons name="map-outline" size={16} color={BrandColors.primaryNavy} />
                <Text style={styles.mapBtnText}>Show on Map</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.dirBtn}
                onPress={() =>
                  openDirections(shelter.latitude, shelter.longitude, shelter.name)
                }
              >
                <Ionicons name="navigate" size={16} color="#FFFFFF" />
                <Text style={styles.dirBtnText}>Directions</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Dash.bg },
  scrollContent: { padding: 20, paddingBottom: 40 },
  intro: { fontSize: 15, lineHeight: 22, color: Dash.muted, marginBottom: 12 },
  empty: { fontSize: 16, lineHeight: 22, color: Dash.text },
  authorityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderRadius: 12,
    padding: 11,
    marginBottom: 10,
  },
  authorityText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#166534' },
  card: {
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
    gap: 8,
  },
  confirmedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    flexShrink: 1,
  },
  confirmedText: { fontSize: 10, fontWeight: '700', color: '#15803D' },
  distanceBadge: {
    fontSize: 12,
    fontWeight: '800',
    color: BrandColors.sensorTeal,
  },
  name: { fontSize: 16, fontWeight: '800', color: BrandColors.primaryNavy },
  address: { fontSize: 12, color: '#475569', marginTop: 4 },
  capacity: { fontSize: 11, color: '#64748B', marginTop: 4 },
  facilitiesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  facilityChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  facilityText: { fontSize: 10, fontWeight: '700', color: '#334155' },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  mapBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  mapBtnText: { fontSize: 12, fontWeight: '700', color: BrandColors.primaryNavy },
  dirBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: BrandColors.primaryNavy,
  },
  dirBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
});
