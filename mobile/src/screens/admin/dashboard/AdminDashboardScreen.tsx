import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandHeader } from '@/components/common/BrandHeader';
import {
  AccountStatusBadge,
  RoleBadge,
  VerificationBadge,
} from '@/components/common/StatusBadge';
import { extractApiErrorMessage } from '@/config/api';
import { BrandColors } from '@/constants/theme';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import {
  AdminStatsDTO,
  AuditLogDTO,
  AuthUser,
  VerificationApplicationDTO,
} from '@/types/auth';

type AdminTab = 'overview' | 'applications' | 'users' | 'rescuers' | 'audit' | 'profile';

export default function AdminDashboardScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<AdminStatsDTO | null>(null);
  const [applications, setApplications] = useState<VerificationApplicationDTO[]>([]);
  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [rescuersList, setRescuersList] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDTO[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('pending');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'admin') {
      router.replace(resolveDashboardRoute(user));
    }
  }, [user, router]);

  const loadData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const [statsData, appsData, usersData, rescuersData, logsData] =
        await Promise.all([
          authApi.getAdminStats(),
          authApi.getAdminApplications({
            status: statusFilter,
            role: roleFilter === 'all' ? undefined : roleFilter,
            search: searchQuery.trim() || undefined,
          }),
          authApi.getAdminUsers({ search: searchQuery.trim() || undefined }),
          authApi.getAdminRescuers({ search: searchQuery.trim() || undefined }),
          authApi.getAuditLogs(40),
        ]);

      setStats(statsData);
      setApplications(appsData);
      setUsersList(usersData);
      setRescuersList(rescuersData);
      setAuditLogs(logsData);
    } catch (err) {
      Alert.alert('Admin Sync Error', extractApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, statusFilter, roleFilter, searchQuery]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  if (!user || user.role !== 'admin') return null;

  const handleToggleAccountStatus = async (target: AuthUser) => {
    const nextStatus = target.accountStatus === 'active' ? 'suspended' : 'active';
    Alert.alert(
      nextStatus === 'suspended' ? 'Suspend Account?' : 'Reactivate Account?',
      `${target.fullName} (${target.email}) will be marked as ${nextStatus}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: nextStatus === 'suspended' ? 'destructive' : 'default',
          onPress: async () => {
            try {
              await authApi.updateAccountStatus(
                target.id,
                nextStatus,
                `Updated by admin ${user.email}`
              );
              loadData();
            } catch (err) {
              Alert.alert('Action Failed', extractApiErrorMessage(err));
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <BrandHeader
          title="Administrator Console"
          subtitle={`Signed in as ${user.fullName}`}
          rightAction={{
            label: 'Logout',
            icon: 'log-out-outline',
            onPress: signOut,
            destructive: true,
          }}
        />

        {/* Horizontal Tab Navigation */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {(
            [
              ['overview', 'Overview'],
              ['applications', 'Verifications'],
              ['users', 'Users'],
              ['rescuers', 'Rescuers'],
              ['audit', 'Audit Logs'],
              ['profile', 'Profile'],
            ] as [AdminTab, string][]
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setTab(key)}
              >
                <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={BrandColors.primaryNavy} />
          </View>
        ) : null}

        {/* OVERVIEW TAB */}
        {!loading && tab === 'overview' && stats ? (
          <View>
            <View style={styles.statsGrid}>
              {[
                { label: 'Total Users', value: stats.totalUsers, tone: '#0B2D48' },
                { label: 'Total Rescuers', value: stats.totalRescuers, tone: '#0097B2' },
                { label: 'Pending Users', value: stats.pendingUsers, tone: '#D97706' },
                { label: 'Pending Rescuers', value: stats.pendingRescuers, tone: '#F36F21' },
                { label: 'Approved Users', value: stats.approvedUsers, tone: '#15803D' },
                { label: 'Approved Rescuers', value: stats.approvedRescuers, tone: '#16A34A' },
                { label: 'Rejected Apps', value: stats.rejectedApplications, tone: '#DC2626' },
                { label: 'Resubmissions', value: stats.resubmissionApplications, tone: '#EA580C' },
              ].map((stat) => (
                <View key={stat.label} style={styles.statCard}>
                  <Text style={[styles.statValue, { color: stat.tone }]}>
                    {stat.value}
                  </Text>
                  <Text style={styles.statLabel}>{stat.label}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={styles.ctaReviewBtn}
              onPress={() => {
                setStatusFilter('pending');
                setTab('applications');
              }}
            >
              <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.ctaReviewText}>
                Review Pending Applications ({stats.pendingUsers + stats.pendingRescuers})
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* APPLICATIONS TAB */}
        {!loading && tab === 'applications' ? (
          <View>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={18} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search name, email, ref, or org..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {[
                ['pending', 'Pending'],
                ['resubmission_required', 'Resubmission'],
                ['approved', 'Approved'],
                ['rejected', 'Rejected'],
                ['all', 'All'],
              ].map(([k, lbl]) => (
                <TouchableOpacity
                  key={k}
                  style={[styles.filterChip, statusFilter === k && styles.filterChipActive]}
                  onPress={() => setStatusFilter(k)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      statusFilter === k && styles.filterChipTextActive,
                    ]}
                  >
                    {lbl}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.roleFilterRow}>
              {(['all', 'user', 'rescuer'] as const).map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleBtn, roleFilter === r && styles.roleBtnActive]}
                  onPress={() => setRoleFilter(r)}
                >
                  <Text
                    style={[
                      styles.roleBtnText,
                      roleFilter === r && styles.roleBtnTextActive,
                    ]}
                  >
                    {r === 'all' ? 'All Roles' : r === 'user' ? 'Users' : 'Rescuers'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {applications.length === 0 ? (
              <Text style={styles.emptyText}>No matching verification applications.</Text>
            ) : (
              applications.map((app) => (
                <TouchableOpacity
                  key={app.id}
                  style={styles.listCard}
                  onPress={() => router.push(`/admin-application/${app.id}`)}
                  activeOpacity={0.8}
                >
                  <View style={styles.listCardTop}>
                    <RoleBadge role={app.applicantRole} />
                    <VerificationBadge status={app.status} />
                  </View>
                  <Text style={styles.listName}>{app.personalSnapshot.fullName}</Text>
                  <Text style={styles.listSub}>{app.personalSnapshot.email}</Text>
                  {app.rescuerSnapshot?.organizationName ? (
                    <Text style={styles.listOrg}>
                      {app.rescuerSnapshot.organizationName} •{' '}
                      {app.rescuerSnapshot.designation}
                    </Text>
                  ) : null}
                  <View style={styles.listFooter}>
                    <Text style={styles.listRef}>{app.applicationReferenceNumber}</Text>
                    <Text style={styles.reviewLink}>Inspect & Review →</Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </View>
        ) : null}

        {/* USERS MANAGEMENT TAB */}
        {!loading && tab === 'users' ? (
          <View>
            {usersList.length === 0 ? (
              <Text style={styles.emptyText}>No registered users found.</Text>
            ) : (
              usersList.map((u) => (
                <View key={u.id} style={styles.listCard}>
                  <View style={styles.listCardTop}>
                    <VerificationBadge status={u.verificationStatus} />
                    <AccountStatusBadge status={u.accountStatus} />
                  </View>
                  <Text style={styles.listName}>{u.fullName}</Text>
                  <Text style={styles.listSub}>{u.email}</Text>
                  <Text style={styles.listRef}>{u.applicationReferenceNumber}</Text>
                  <View style={styles.manageRow}>
                    <TouchableOpacity
                      style={styles.smallOutlineBtn}
                      onPress={() => router.push(`/admin-application/${u.id}`)}
                    >
                      <Text style={styles.smallOutlineText}>Review Docs</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.smallOutlineBtn,
                        u.accountStatus === 'active'
                          ? styles.suspendBtn
                          : styles.reactivateBtn,
                      ]}
                      onPress={() => handleToggleAccountStatus(u)}
                    >
                      <Text
                        style={
                          u.accountStatus === 'active'
                            ? styles.suspendText
                            : styles.reactivateText
                        }
                      >
                        {u.accountStatus === 'active' ? 'Suspend' : 'Reactivate'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* RESCUERS MANAGEMENT TAB */}
        {!loading && tab === 'rescuers' ? (
          <View>
            {rescuersList.length === 0 ? (
              <Text style={styles.emptyText}>No registered rescuers found.</Text>
            ) : (
              rescuersList.map((r) => (
                <View key={r.id} style={styles.listCard}>
                  <View style={styles.listCardTop}>
                    <VerificationBadge status={r.verificationStatus} />
                    <AccountStatusBadge status={r.accountStatus} />
                  </View>
                  <Text style={styles.listName}>{r.fullName}</Text>
                  <Text style={styles.listSub}>{r.email}</Text>
                  {r.rescuerProfile ? (
                    <Text style={styles.listOrg}>
                      {r.rescuerProfile.organizationName} •{' '}
                      {r.rescuerProfile.designation}
                    </Text>
                  ) : null}
                  <View style={styles.manageRow}>
                    <TouchableOpacity
                      style={styles.smallOutlineBtn}
                      onPress={() => router.push(`/admin-application/${r.id}`)}
                    >
                      <Text style={styles.smallOutlineText}>Review Docs</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.smallOutlineBtn,
                        r.accountStatus === 'active'
                          ? styles.suspendBtn
                          : styles.reactivateBtn,
                      ]}
                      onPress={() => handleToggleAccountStatus(r)}
                    >
                      <Text
                        style={
                          r.accountStatus === 'active'
                            ? styles.suspendText
                            : styles.reactivateText
                        }
                      >
                        {r.accountStatus === 'active' ? 'Suspend' : 'Reactivate'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* AUDIT LOGS TAB */}
        {!loading && tab === 'audit' ? (
          <View>
            {auditLogs.map((log) => (
              <View key={log.id} style={styles.auditCard}>
                <View style={styles.listCardTop}>
                  <Text style={styles.auditAction}>{log.action}</Text>
                  <Text style={styles.auditDate}>
                    {new Date(log.createdAt).toLocaleString()}
                  </Text>
                </View>
                <Text style={styles.auditActor}>
                  Actor: {log.actorRole.toUpperCase()} ({log.actorEmail || 'system'})
                </Text>
                {log.details ? (
                  <Text style={styles.auditDetails}>
                    {JSON.stringify(log.details)}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {/* PROFILE TAB */}
        {!loading && tab === 'profile' ? (
          <View style={styles.listCard}>
            <Text style={styles.sectionTitle}>Administrator Profile</Text>
            <View style={styles.profileRow}>
              <Text style={styles.profileKey}>Name</Text>
              <Text style={styles.profileVal}>{user.fullName}</Text>
            </View>
            <View style={styles.profileRow}>
              <Text style={styles.profileKey}>Email</Text>
              <Text style={styles.profileVal}>{user.email}</Text>
            </View>
            <View style={styles.profileRow}>
              <Text style={styles.profileKey}>Role</Text>
              <Text style={styles.profileVal}>SYSTEM ADMINISTRATOR</Text>
            </View>
            <View style={styles.profileRow}>
              <Text style={styles.profileKey}>Status</Text>
              <Text style={styles.profileVal}>ACTIVE / APPROVED</Text>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  tabsRow: { gap: 8, paddingBottom: 14 },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  tabPillActive: { backgroundColor: BrandColors.primaryNavy },
  tabPillText: { fontSize: 12, fontWeight: '700', color: BrandColors.primaryNavy },
  tabPillTextActive: { color: '#FFFFFF' },
  loaderWrap: { paddingVertical: 40, alignItems: 'center' },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  statCard: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statValue: { fontSize: 24, fontWeight: '800' },
  statLabel: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 4 },
  ctaReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: BrandColors.primaryNavy,
    borderRadius: 12,
    paddingVertical: 14,
  },
  ctaReviewText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 13,
    color: BrandColors.primaryNavy,
  },
  filterRow: { gap: 8, paddingBottom: 10 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  filterChipActive: {
    backgroundColor: BrandColors.sensorTeal,
    borderColor: BrandColors.sensorTeal,
  },
  filterChipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  filterChipTextActive: { color: '#FFFFFF' },
  roleFilterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  roleBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  roleBtnActive: { backgroundColor: '#E0F2FE' },
  roleBtnText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  roleBtnTextActive: { color: '#0369A1' },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    fontSize: 13,
    marginVertical: 24,
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  listCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  listName: { fontSize: 15, fontWeight: '800', color: BrandColors.primaryNavy },
  listSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  listOrg: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.sensorTeal,
    marginTop: 4,
  },
  listFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  listRef: { fontSize: 11, fontWeight: '700', color: '#475569', marginTop: 4 },
  reviewLink: { fontSize: 12, fontWeight: '800', color: BrandColors.alertOrange },
  manageRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  smallOutlineBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  smallOutlineText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  suspendBtn: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  suspendText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  reactivateBtn: { backgroundColor: '#DCFCE7', borderColor: '#BBF7D0' },
  reactivateText: { fontSize: 12, fontWeight: '700', color: '#15803D' },
  auditCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  auditAction: { fontSize: 12, fontWeight: '800', color: BrandColors.primaryNavy },
  auditDate: { fontSize: 10, color: '#64748B' },
  auditActor: { fontSize: 11, color: '#475569', marginTop: 2 },
  auditDetails: { fontSize: 10, color: '#64748B', marginTop: 4 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 10,
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  profileKey: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  profileVal: { fontSize: 12, fontWeight: '700', color: BrandColors.primaryNavy },
});
