import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PasswordField } from '@/components/forms/FormField';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { extractApiErrorMessage } from '@/config/api';
import { BrandColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { UserPreferences } from '@/types/auth';

export default function SettingsScreen() {
  const router = useRouter();
  const { user, updateAuthUser, signOut } = useAuth();

  const [aboutOpen, setAboutOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [updatingPw, setUpdatingPw] = useState(false);

  if (!user) return null;

  const prefs: UserPreferences = user.preferences || {
    disasterAlertsEnabled: true,
    sosUpdatesEnabled: true,
    rescuerMessagesEnabled: true,
    shareSafetyWithRescuers: true,
    shareLocationOnSos: true,
  };

  const togglePref = async (key: keyof UserPreferences, val: boolean) => {
    try {
      const updated = await authApi.updatePreferences({ [key]: val });
      updateAuthUser(updated);
    } catch (err) {
      Alert.alert('Update Failed', extractApiErrorMessage(err));
    }
  };

  const handlePasswordChange = async () => {
    if (!currentPassword || newPassword.length < 8) {
      Alert.alert(
        'Validation',
        'Current password and strong new password (8+ chars, letters & numbers) required.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Validation', 'New passwords do not match.');
      return;
    }

    setUpdatingPw(true);
    try {
      const updated = await authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      updateAuthUser(updated);
      setPwOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Success', 'Password changed securely.');
    } catch (err) {
      Alert.alert('Error', extractApiErrorMessage(err));
    } finally {
      setUpdatingPw(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <DashboardTopBar title="Settings" showBack />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Account Settings */}
        <Text style={styles.groupHeading}>Account Settings</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.navRow}
            onPress={() => router.push('/(user)/profile')}
          >
            <Ionicons name="person-outline" size={19} color={BrandColors.primaryNavy} />
            <Text style={styles.navLabel}>Edit Profile & Personal Info</Text>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.navRow}
            onPress={() => router.push('/(user)/verification')}
          >
            <Ionicons name="id-card-outline" size={19} color={BrandColors.sensorTeal} />
            <Text style={styles.navLabel}>Citizenship Verification Status</Text>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.navRow, styles.lastRow]}
            onPress={() => setPwOpen(true)}
          >
            <Ionicons name="key-outline" size={19} color={BrandColors.primaryNavy} />
            <Text style={styles.navLabel}>Password Management</Text>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>
        </View>

        {/* Notification Preferences */}
        <Text style={styles.groupHeading}>Notifications</Text>
        <View style={styles.card}>
          {(
            [
              ['disasterAlertsEnabled', 'Disaster alerts'],
              ['sosUpdatesEnabled', 'SOS updates'],
              ['rescuerMessagesEnabled', 'Messages'],
            ] as [keyof UserPreferences, string][]
          ).map(([key, label], idx, arr) => (
            <View
              key={key}
              style={[styles.switchRow, idx === arr.length - 1 && styles.lastRow]}
            >
              <Text style={styles.switchLabel}>{label}</Text>
              <Switch
                value={prefs[key]}
                onValueChange={(val) => togglePref(key, val)}
                trackColor={{ true: BrandColors.sensorTeal, false: '#CBD5E1' }}
              />
            </View>
          ))}
        </View>

        {/* Privacy Settings */}
        <Text style={styles.groupHeading}>Privacy</Text>
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchBody}>
              <Text style={styles.switchLabel}>Share your safety status</Text>
              <Text style={styles.switchSub}>
                Rescuers can see whether you marked yourself safe or needing help.
              </Text>
            </View>
            <Switch
              value={prefs.shareSafetyWithRescuers}
              onValueChange={(val) => togglePref('shareSafetyWithRescuers', val)}
              trackColor={{ true: BrandColors.sensorTeal, false: '#CBD5E1' }}
            />
          </View>
          <View style={[styles.switchRow, styles.lastRow]}>
            <View style={styles.switchBody}>
              <Text style={styles.switchLabel}>Share location with SOS</Text>
              <Text style={styles.switchSub}>
                Your location can be included if SOS sending is connected later.
              </Text>
            </View>
            <Switch
              value={prefs.shareLocationOnSos}
              onValueChange={(val) => togglePref('shareLocationOnSos', val)}
              trackColor={{ true: BrandColors.sensorTeal, false: '#CBD5E1' }}
            />
          </View>
        </View>

        {/* Support & About */}
        <Text style={styles.groupHeading}>Support & Information</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.navRow} onPress={() => setHelpOpen(true)}>
            <Ionicons name="help-circle-outline" size={19} color={BrandColors.primaryNavy} />
            <Text style={styles.navLabel}>Help and Support</Text>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.navRow, styles.lastRow]}
            onPress={() => setAboutOpen(true)}
          >
            <Ionicons name="information-circle-outline" size={19} color={BrandColors.primaryNavy} />
            <Text style={styles.navLabel}>About SurakshaAI</Text>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={signOut}>
          <Ionicons name="log-out-outline" size={19} color="#FFFFFF" />
          <Text style={styles.logoutText}>Logout of SurakshaAI</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Change Password Modal */}
      <Modal
        visible={pwOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPwOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Update Password</Text>
            <PasswordField
              label="Current Password"
              required
              value={currentPassword}
              onChangeText={setCurrentPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((v) => !v)}
            />
            <PasswordField
              label="New Password"
              required
              value={newPassword}
              onChangeText={setNewPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((v) => !v)}
            />
            <PasswordField
              label="Confirm Password"
              required
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((v) => !v)}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setPwOpen(false)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handlePasswordChange}
                disabled={updatingPw}
              >
                {updatingPw ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.confirmText}>Update</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Help Modal */}
      <Modal
        visible={helpOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHelpOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Help & Support</Text>
            <Text style={styles.modalBodyText}>
              • Verification issues: Upload clear front & back photos in
              Citizenship Verification.{'\n'}• In life-threatening danger, dial
              Nepal Police (100), Fire (101), Ambulance (102), or NEOC (1149).
            </Text>
            <TouchableOpacity
              style={styles.confirmBtn}
              onPress={() => setHelpOpen(false)}
            >
              <Text style={styles.confirmText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* About SurakshaAI Modal */}
      <Modal
        visible={aboutOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAboutOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Image
              source={require('@/assets/images/suraksha-logo-full.png')}
              style={styles.aboutLogo}
              resizeMode="contain"
            />
            <Text style={styles.modalTitle}>About SurakshaAI</Text>
            <Text style={styles.modalBodyText}>
              SurakshaAI is a final-year university project built to deliver
              verified disaster information, citizen incident reporting, identity
              verification, and coordinated emergency response across Nepal.
            </Text>
            <TouchableOpacity
              style={styles.confirmBtn}
              onPress={() => setAboutOpen(false)}
            >
              <Text style={styles.confirmText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  scrollContent: { padding: 18, paddingBottom: 40 },
  groupHeading: {
    fontSize: 13,
    fontWeight: '600',
    color: '#57534E',
    marginBottom: 8,
    marginTop: 6,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  lastRow: { borderBottomWidth: 0 },
  navLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: BrandColors.primaryNavy },
  switchBody: { flex: 1 },
  switchLabel: { fontSize: 13, fontWeight: '700', color: BrandColors.primaryNavy },
  switchSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#DC2626',
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 8,
  },
  logoutText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20 },
  aboutLogo: { width: 170, height: 150, alignSelf: 'center', marginBottom: 10 },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginBottom: 10,
  },
  modalBodyText: { fontSize: 13, color: '#475569', lineHeight: 20, marginBottom: 16 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: BrandColors.primaryNavy,
    alignItems: 'center',
  },
  confirmText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
