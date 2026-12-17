import React, { useEffect, useState } from 'react';
import {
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
import { RoleBadge, VerificationBadge } from '@/components/common/StatusBadge';
import { BrandColors } from '@/constants/theme';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';

export default function RescuerDashboardScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<'command' | 'profile'>('command');

  useEffect(() => {
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'rescuer' || user.verificationStatus !== 'approved') {
      router.replace(resolveDashboardRoute(user));
    }
  }, [user, router]);

  if (!user || user.role !== 'rescuer' || user.verificationStatus !== 'approved') {
    return null;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <BrandHeader
          rightAction={{
            label: 'Logout',
            icon: 'log-out-outline',
            onPress: signOut,
            destructive: true,
          }}
        />

        {/* Rescuer Identity Hero */}
        <View style={styles.heroCard}>
          <View style={styles.orgHeader}>
            <View style={styles.badgeRow}>
              <RoleBadge role="rescuer" />
              <VerificationBadge status={user.verificationStatus} />
            </View>
          </View>
          <Text style={styles.rescuerName}>{user.fullName}</Text>
          <Text style={styles.orgName}>
            {user.rescuerProfile?.organizationName || 'Verified Rescue Unit'}
          </Text>
          <Text style={styles.designation}>
            {user.rescuerProfile?.designation}
            {user.rescuerProfile?.employeeId
              ? ` • ID: ${user.rescuerProfile.employeeId}`
              : ''}
          </Text>
        </View>

        {/* Dashboard Navigation */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'command' && styles.tabBtnActive]}
            onPress={() => setActiveTab('command')}
          >
            <Ionicons
              name="shield-outline"
              size={16}
              color={activeTab === 'command' ? '#FFFFFF' : BrandColors.primaryNavy}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'command' && styles.tabTextActive,
              ]}
            >
              Rescuer Portal
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'profile' && styles.tabBtnActive]}
            onPress={() => setActiveTab('profile')}
          >
            <Ionicons
              name="id-card-outline"
              size={16}
              color={activeTab === 'profile' ? '#FFFFFF' : BrandColors.primaryNavy}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'profile' && styles.tabTextActive,
              ]}
            >
              Responder Profile
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'command' ? (
          <View>
            <View style={styles.verifiedBanner}>
              <Ionicons name="checkmark-done-circle" size={20} color="#15803D" />
              <Text style={styles.verifiedBannerText}>
                Verified Rescuer Access Granted. Your official organization
                credentials have been approved by the administrator.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.emergencyLink}
              onPress={() => router.push('/guest-portal')}
            >
              <Ionicons name="call" size={20} color="#DC2626" />
              <View style={styles.flex}>
                <Text style={styles.linkTitle}>Emergency Reference Helplines</Text>
                <Text style={styles.linkSub}>
                  Quick dial Nepal Police, Fire, Ambulance & NEOC
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#64748B" />
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>
              Planned Rescuer Modules (Placeholders)
            </Text>
            {[
              {
                title: 'Verified Incident Dispatch Queue',
                desc: 'Placeholder for responding to administrator-verified disasters.',
                icon: 'flash-outline' as const,
              },
              {
                title: 'Field Rescue Team Coordination',
                desc: 'Placeholder for field status & deployment logging.',
                icon: 'people-outline' as const,
              },
              {
                title: 'Tactical Disaster Map & Routes',
                desc: 'Placeholder for response routing and safe zone overlay.',
                icon: 'navigate-outline' as const,
              },
            ].map((item) => (
              <View key={item.title} style={styles.placeholderBox}>
                <Ionicons name={item.icon} size={20} color="#64748B" />
                <View style={styles.flex}>
                  <Text style={styles.placeholderTitle}>{item.title}</Text>
                  <Text style={styles.placeholderDesc}>{item.desc}</Text>
                </View>
                <Text style={styles.placeholderTag}>Placeholder</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.profileCard}>
            <Text style={styles.sectionTitle}>Verified Rescuer Credentials</Text>
            {[
              ['Full Name', user.fullName],
              ['Email', user.email],
              ['Phone', user.phone || '—'],
              ['Organization', user.rescuerProfile?.organizationName || '—'],
              ['Organization Type', user.rescuerProfile?.organizationType || '—'],
              ['Designation', user.rescuerProfile?.designation || '—'],
              ...(user.rescuerProfile?.employeeId
                ? [['Employee / Rescuer ID', user.rescuerProfile.employeeId]]
                : []),
              ['Reference Number', user.applicationReferenceNumber || '—'],
              [
                'Assigned Location',
                user.address
                  ? `${user.address.municipality}, ${user.address.district}, ${user.address.province}`
                  : '—',
              ],
            ].map(([k, v]) => (
              <View key={k} style={styles.profileRow}>
                <Text style={styles.profileKey}>{k}</Text>
                <Text style={styles.profileVal}>{v}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  flex: { flex: 1 },
  heroCard: {
    backgroundColor: BrandColors.primaryNavy,
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
  },
  orgHeader: { marginBottom: 10 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rescuerName: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  orgName: { fontSize: 13, fontWeight: '700', color: '#38BDF8', marginTop: 4 },
  designation: { fontSize: 12, color: '#CBD5E1', marginTop: 2 },
  tabBar: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  tabBtnActive: { backgroundColor: BrandColors.primaryNavy },
  tabText: { fontSize: 12, fontWeight: '700', color: BrandColors.primaryNavy },
  tabTextActive: { color: '#FFFFFF' },
  verifiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#DCFCE7',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  verifiedBannerText: { flex: 1, fontSize: 12, color: '#166534', fontWeight: '600' },
  emergencyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 18,
  },
  linkTitle: { fontSize: 14, fontWeight: '700', color: BrandColors.primaryNavy },
  linkSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 10,
  },
  placeholderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    marginBottom: 10,
  },
  placeholderTitle: { fontSize: 13, fontWeight: '700', color: BrandColors.primaryNavy },
  placeholderDesc: { fontSize: 11, color: '#64748B', marginTop: 2 },
  placeholderTag: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  profileKey: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  profileVal: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
    flex: 1,
    textAlign: 'right',
  },
});
