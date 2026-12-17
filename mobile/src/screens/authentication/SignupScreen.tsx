import React from 'react';
import {
  Image,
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

export default function AccountSelectionScreen() {
  const router = useRouter();
  const { continueAsGuest } = useAuth();

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <BrandHeader
          title="Choose Account Type"
          subtitle="Select how you will participate in the SurakshaAI disaster verification & alert network."
          onBack={() => router.back()}
        />

        <View style={styles.logoBanner}>
          <Image
            source={require('@/assets/images/header-logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>

        {/* Option 1: Register as Citizen User */}
        <TouchableOpacity
          style={styles.optionCard}
          onPress={() => router.push('/register-user')}
          activeOpacity={0.82}
        >
          <View style={[styles.iconBox, { backgroundColor: '#E0F2FE' }]}>
            <Ionicons name="person" size={26} color={BrandColors.sensorTeal} />
          </View>

          <View style={styles.optionBody}>
            <Text style={styles.optionTitle}>Register as User</Text>
            <Text style={styles.optionDescription}>
              For citizens. Requires Nepalese citizenship front & back photos for
              identity verification.
            </Text>
            <View style={styles.reqRow}>
              <Text style={styles.reqPill}>Citizenship Front & Back</Text>
              <Text style={styles.reqPill}>Admin Verified</Text>
            </View>
          </View>

          <Ionicons name="chevron-forward" size={20} color="#64748B" />
        </TouchableOpacity>

        {/* Option 2: Register as Rescuer */}
        <TouchableOpacity
          style={styles.optionCard}
          onPress={() => router.push('/register-rescuer')}
          activeOpacity={0.82}
        >
          <View style={[styles.iconBox, { backgroundColor: '#FFF7ED' }]}>
            <Ionicons name="medkit" size={26} color={BrandColors.alertOrange} />
          </View>

          <View style={styles.optionBody}>
            <Text style={styles.optionTitle}>Register as Rescuer</Text>
            <Text style={styles.optionDescription}>
              For authorized responders, NGOs & emergency agencies. Requires
              citizenship, official ID card & authorization certificate.
            </Text>
            <View style={styles.reqRow}>
              <Text style={styles.reqPill}>Citizenship + Employee ID</Text>
              <Text style={styles.reqPill}>Certificate</Text>
            </View>
          </View>

          <Ionicons name="chevron-forward" size={20} color="#64748B" />
        </TouchableOpacity>

        <View style={styles.infoNote}>
          <Ionicons name="shield-checkmark-outline" size={18} color="#475569" />
          <Text style={styles.infoNoteText}>
            Administrator accounts cannot be created publicly. Administrators sign in
            directly through the common Sign In screen.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.guestLinkBtn}
          onPress={continueAsGuest}
          activeOpacity={0.8}
        >
          <Text style={styles.guestLinkText}>
            Or continue as Guest for public emergency contacts →
          </Text>
        </TouchableOpacity>

        <View style={styles.footerRow}>
          <Text style={styles.footerLabel}>Already have an account? </Text>
          <TouchableOpacity onPress={() => router.replace('/login')}>
            <Text style={styles.footerAction}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 36,
  },
  logoBanner: {
    alignItems: 'center',
    marginBottom: 18,
  },
  logo: {
    width: 190,
    height: 44,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    shadowColor: BrandColors.primaryNavy,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  optionBody: {
    flex: 1,
    paddingRight: 8,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
  },
  optionDescription: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 17,
  },
  reqRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  reqPill: {
    fontSize: 10,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
  },
  infoNoteText: {
    flex: 1,
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
  },
  guestLinkBtn: {
    alignItems: 'center',
    marginTop: 18,
    paddingVertical: 8,
  },
  guestLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.sensorTeal,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 16,
  },
  footerLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  footerAction: {
    fontSize: 13,
    fontWeight: '800',
    color: BrandColors.alertOrange,
  },
});
