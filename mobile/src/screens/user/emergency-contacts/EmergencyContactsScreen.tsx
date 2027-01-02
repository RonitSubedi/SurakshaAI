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
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { BrandColors, Dash } from '@/constants/theme';
import { authApi } from '@/services/authentication/authApi';
import { PublicEmergencyInfoDTO } from '@/types/auth';

const FALLBACK_CONTACTS: PublicEmergencyInfoDTO['emergencyContacts'] = [
  {
    id: 'disaster-helpline',
    service: 'Disaster helpline',
    number: '1234',
    description: 'Report a disaster or ask for rescue. Free, 24 hours.',
  },
  {
    id: 'nepal-police',
    service: 'Police',
    number: '100',
    description: 'Nepal Police emergency.',
  },
  {
    id: 'fire-brigade',
    service: 'Fire',
    number: '101',
    description: 'Fire Brigade.',
  },
  {
    id: 'ambulance',
    service: 'Ambulance',
    number: '102',
    description: 'Medical emergency transport.',
  },
  {
    id: 'traffic',
    service: 'Traffic',
    number: '103',
    description: 'Traffic Police.',
  },
  {
    id: 'apf',
    service: 'Armed Police rescue',
    number: '1114',
    description: 'Armed Police Force rescue.',
  },
];

export default function EmergencyContactsScreen() {
  const [contacts, setContacts] = useState(FALLBACK_CONTACTS);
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
      .catch(() => undefined)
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

  const primary = contacts.find((item) => item.number === '1234') || FALLBACK_CONTACTS[0];
  const others = contacts.filter((item) => item.number !== '1234');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <DashboardTopBar title="Emergency contacts" showBack />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>
          Call these official Nepal numbers. SurakshaAI does not replace emergency services.
        </Text>
        {loading ? <ActivityIndicator color={BrandColors.primaryNavy} /> : null}

        <View style={styles.primaryCard}>
          <Text style={styles.primaryLabel}>{primary.service}</Text>
          <Text style={styles.primaryNumber}>{primary.number}</Text>
          <Text style={styles.primaryHelp}>{primary.description}</Text>
          <TouchableOpacity
            style={styles.primaryCall}
            onPress={() => callNumber(primary.number)}
            accessibilityLabel="Call 1234"
          >
            <Text style={styles.primaryCallText}>Call 1234</Text>
          </TouchableOpacity>
        </View>

        {others.map((contact) => (
          <View key={contact.id} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>
                {contact.service} {contact.number}
              </Text>
              <Text style={styles.rowSub}>{contact.description}</Text>
            </View>
            <TouchableOpacity
              style={styles.callBtn}
              onPress={() => callNumber(contact.number)}
              accessibilityLabel={`Call ${contact.number}`}
            >
              <Text style={styles.callText}>Call</Text>
            </TouchableOpacity>
          </View>
        ))}

        <Text style={styles.note}>
          Hello Sarkar 1111 is for government complaints, not life-threatening emergencies.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F7FB' },
  scrollContent: { padding: 20, paddingBottom: 36 },
  intro: { fontSize: 15, lineHeight: 22, color: BrandColors.textSecondary, marginBottom: 16 },
  primaryCard: {
    backgroundColor: Dash.surface,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E6EEF5',
    marginBottom: 16,
  },
  primaryLabel: { fontSize: 14, fontWeight: '700', color: BrandColors.primaryNavy },
  primaryNumber: {
    marginTop: 6,
    fontSize: 36,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
    letterSpacing: 1,
  },
  primaryHelp: { marginTop: 8, fontSize: 15, lineHeight: 22, color: BrandColors.textSecondary },
  primaryCall: {
    marginTop: 16,
    minHeight: 52,
    borderRadius: 10,
    backgroundColor: Dash.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCallText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6EEF5',
    marginBottom: 10,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: BrandColors.primaryNavy },
  rowSub: { marginTop: 2, fontSize: 14, lineHeight: 20, color: BrandColors.textSecondary },
  callBtn: {
    minWidth: 72,
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: Dash.red,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  callText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  note: { marginTop: 8, fontSize: 13, lineHeight: 19, color: BrandColors.textSecondary },
});
