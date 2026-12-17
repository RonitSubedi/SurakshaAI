import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { BrandHeader } from '@/components/common/BrandHeader';
import { BrandColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { PublicEmergencyInfoDTO } from '@/types/auth';

const FALLBACK_PUBLIC_INFO: PublicEmergencyInfoDTO = {
  notice:
    'Public emergency reference contacts are always accessible without identity verification.',
  emergencyContacts: [
    {
      id: 'nepal-police',
      service: 'Nepal Police Emergency',
      number: '100',
      description: 'Immediate police assistance',
    },
    {
      id: 'fire-brigade',
      service: 'Fire Brigade',
      number: '101',
      description: 'Fire & urban rescue dispatch',
    },
    {
      id: 'ambulance',
      service: 'Ambulance Service',
      number: '102',
      description: 'Medical emergency transport',
    },
    {
      id: 'neoc',
      service: 'National Emergency Operations Center',
      number: '1149',
      description: 'Disaster coordination helpline',
    },
  ],
  safetyGuidance: [
    {
      id: 'prep-kit',
      title: 'Emergency Go-Bag Readiness',
      summary:
        'Keep drinking water, flashlight, basic first aid, ID copies, and a charged power bank ready.',
    },
    {
      id: 'official-channels',
      title: 'Verify Before Sharing',
      summary:
        'Wait for official authority advisories before acting on unverified rumors.',
    },
  ],
  plannedPlaceholders: [
    'Live Disaster Alerts Feed (Planned next phase)',
    'Interactive Disaster Map (Planned next phase)',
    'Safe Locations Directory (Planned next phase)',
  ],
};

export default function GuestPortalScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [info, setInfo] = useState<PublicEmergencyInfoDTO>(FALLBACK_PUBLIC_INFO);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    authApi
      .getPublicEmergencyInfo()
      .then((data) => {
        if (active) setInfo(data);
      })
      .catch(() => {
        // Keep static official Nepal reference numbers available offline
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDial = (number: string) => {
    Linking.openURL(`tel:${number}`).catch(() => undefined);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <BrandHeader
          title="Public Emergency Access"
          subtitle="Accessible to guests and unverified accounts without login."
          onBack={() => router.back()}
          rightAction={
            !user
              ? {
                  label: 'Sign In',
                  icon: 'log-in-outline',
                  onPress: () => router.replace('/login'),
                }
              : undefined
          }
        />

        <View style={styles.noticeCard}>
          <Ionicons name="information-circle" size={20} color={BrandColors.sensorTeal} />
          <Text style={styles.noticeText}>{info.notice}</Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Official Emergency Helplines</Text>
          {loading ? (
            <ActivityIndicator size="small" color={BrandColors.sensorTeal} />
          ) : null}
        </View>

        {info.emergencyContacts.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.contactCard}
            onPress={() => handleDial(item.number)}
            activeOpacity={0.8}
          >
            <View style={styles.contactIcon}>
              <Ionicons name="call" size={20} color="#DC2626" />
            </View>
            <View style={styles.contactBody}>
              <Text style={styles.contactTitle}>{item.service}</Text>
              <Text style={styles.contactDesc}>{item.description}</Text>
            </View>
            <View style={styles.numberPill}>
              <Text style={styles.numberText}>{item.number}</Text>
            </View>
          </TouchableOpacity>
        ))}

        <Text style={[styles.sectionTitle, styles.sectionMargin]}>
          General Safety Preparedness
        </Text>
        {info.safetyGuidance.map((tip) => (
          <View key={tip.id} style={styles.tipCard}>
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color={BrandColors.primaryNavy}
              style={styles.tipIcon}
            />
            <View style={styles.tipBody}>
              <Text style={styles.tipTitle}>{tip.title}</Text>
              <Text style={styles.tipSummary}>{tip.summary}</Text>
            </View>
          </View>
        ))}

        <Text style={[styles.sectionTitle, styles.sectionMargin]}>
          Planned Public Modules (Placeholders)
        </Text>
        <View style={styles.placeholderCard}>
          <Text style={styles.placeholderNotice}>
            Authentication & Identity Verification Phase: The following modules are
            labelled placeholders and contain no live or invented disaster data.
          </Text>
          {info.plannedPlaceholders.map((label) => (
            <View key={label} style={styles.placeholderRow}>
              <Ionicons name="cube-outline" size={16} color="#64748B" />
              <Text style={styles.placeholderText}>{label}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
  },
  noticeText: { flex: 1, fontSize: 12, color: '#0369A1', lineHeight: 17 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionMargin: { marginTop: 20, marginBottom: 10 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  contactIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  contactBody: { flex: 1, paddingRight: 8 },
  contactTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  contactDesc: { fontSize: 11, color: '#64748B', marginTop: 2 },
  numberPill: {
    backgroundColor: BrandColors.primaryNavy,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  numberText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  tipIcon: { marginRight: 10, marginTop: 2 },
  tipBody: { flex: 1 },
  tipTitle: { fontSize: 13, fontWeight: '700', color: BrandColors.primaryNavy },
  tipSummary: { fontSize: 12, color: '#475569', marginTop: 2, lineHeight: 17 },
  placeholderCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    gap: 10,
  },
  placeholderNotice: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 16,
  },
  placeholderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  placeholderText: { fontSize: 12, fontWeight: '600', color: '#475569' },
});
