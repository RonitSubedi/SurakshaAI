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
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { BrandColors } from '@/constants/theme';
import { authApi } from '@/services/authentication/authApi';
import { PublicEmergencyInfoDTO } from '@/types/auth';

const VERIFIED_NEPAL_FALLBACK: PublicEmergencyInfoDTO['emergencyContacts'] = [
  {
    id: 'nepal-police',
    service: 'Nepal Police Emergency',
    number: '100',
    description: 'Immediate police assistance & public safety dispatch',
  },
  {
    id: 'fire-brigade',
    service: 'Fire Brigade',
    number: '101',
    description: 'Fire & urban rescue emergency service',
  },
  {
    id: 'ambulance',
    service: 'Ambulance Service',
    number: '102',
    description: 'Medical emergency transport',
  },
  {
    id: 'neoc',
    service: 'National Emergency Operations Center (NEOC)',
    number: '1149',
    description: 'Disaster management authority & emergency helpline',
  },
  {
    id: 'apf',
    service: 'Armed Police Force Rescue Helpline',
    number: '1114',
    description: 'Search, rescue & disaster response support',
  },
  {
    id: 'traffic',
    service: 'Traffic Police',
    number: '103',
    description: 'Local emergency road & traffic service',
  },
];

export default function EmergencyContactsScreen() {
  const [contacts, setContacts] = useState(VERIFIED_NEPAL_FALLBACK);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    authApi
      .getPublicEmergencyInfo()
      .then((res) => {
        if (active && res.emergencyContacts.length > 0) {
          setContacts(res.emergencyContacts);
        }
      })
      .catch(() => {
        // Keep verified offline fallback available
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const callNumber = (num: string) => {
    Linking.openURL(`tel:${num}`).catch(() => undefined);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <DashboardTopBar title="Emergency Contacts" showBack />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.banner}>
          <Ionicons name="shield-checkmark" size={18} color="#15803D" />
          <Text style={styles.bannerText}>
            Verified Nepal public emergency numbers. Always accessible even for
            unverified or offline users.
          </Text>
          {loading ? <ActivityIndicator size="small" color="#15803D" /> : null}
        </View>

        {contacts.map((contact) => (
          <View key={contact.id} style={styles.card}>
            <View style={styles.iconCircle}>
              <Ionicons name="call" size={20} color="#DC2626" />
            </View>
            <View style={styles.body}>
              <Text style={styles.name}>{contact.service}</Text>
              <Text style={styles.desc}>{contact.description}</Text>
              <Text style={styles.numberLabel}>Helpline: {contact.number}</Text>
            </View>
            <TouchableOpacity
              style={styles.callBtn}
              onPress={() => callNumber(contact.number)}
              activeOpacity={0.85}
            >
              <Ionicons name="call" size={16} color="#FFFFFF" />
              <Text style={styles.callText}>Call</Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  scrollContent: { padding: 18, paddingBottom: 40 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  bannerText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#166534' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  body: { flex: 1, paddingRight: 10 },
  name: { fontSize: 14, fontWeight: '800', color: BrandColors.primaryNavy },
  desc: { fontSize: 11, color: '#64748B', marginTop: 2, lineHeight: 16 },
  numberLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: BrandColors.sensorTeal,
    marginTop: 4,
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DC2626',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  callText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
