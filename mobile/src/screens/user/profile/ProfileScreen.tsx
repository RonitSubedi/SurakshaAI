import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FormField, PasswordField } from '@/components/forms/FormField';
import { SelectModal } from '@/components/forms/SelectModal';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { extractApiErrorMessage } from '@/config/api';
import { NEPAL_MUNICIPALITIES, NEPAL_PROVINCES } from '@/constants/nepalLocations';
import { Dash } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useUserDashboard } from '@/context/UserDashboardContext';
import { authApi } from '@/services/authentication/authApi';
import { VerificationStatus } from '@/types/auth';

function identityLabel(status: VerificationStatus): { text: string; color: string } {
  switch (status) {
    case 'approved':
      return { text: 'Verified', color: Dash.green };
    case 'pending':
      return { text: 'Pending verification', color: Dash.orange };
    case 'rejected':
      return { text: 'Rejected', color: Dash.red };
    default:
      return { text: 'Not verified', color: Dash.orange };
  }
}

export default function UserProfileScreen() {
  const router = useRouter();
  const { user, updateAuthUser, signOut } = useAuth();
  const { refreshLocationAndWeather } = useUserDashboard();
  const [photoUri, setPhotoUri] = useState<string | null>(user?.avatarDataUrl || null);
  const [info, setInfo] = useState<{ title: string; body: string } | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [province, setProvince] = useState(user?.address?.province || '');
  const [district, setDistrict] = useState(user?.address?.district || '');
  const [municipality, setMunicipality] = useState(user?.address?.municipality || '');

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

  const provinceOptions = useMemo(() => Object.keys(NEPAL_PROVINCES), []);
  const districtOptions = useMemo(
    () => (province ? NEPAL_PROVINCES[province] || [] : []),
    [province]
  );
  const municipalityOptions = useMemo(
    () => (district ? NEPAL_MUNICIPALITIES[district] || [] : []),
    [district]
  );

  useEffect(() => {
    if (!user) return;
    if (user.avatarDataUrl) {
      setPhotoUri(user.avatarDataUrl);
      return;
    }
    if (!user.hasAvatar) {
      setPhotoUri(null);
      return;
    }
    let active = true;
    authApi.fetchAvatarDataUrl().then((url) => {
      if (active && url) setPhotoUri(url);
    });
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  const initials = user.fullName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const identity = identityLabel(user.verificationStatus);

  const savePhotoAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setPhotoUri(asset.uri);
    setSaving(true);
    try {
      const updated = await authApi.uploadAvatar(
        asset.uri,
        asset.fileName || 'profile.jpg',
        asset.mimeType || 'image/jpeg'
      );
      updateAuthUser(updated);
    } catch (err) {
      Alert.alert('Could not save photo', extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const pickFromLibrary = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photo access', 'Allow photo access to choose a profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled && result.assets[0]) {
      await savePhotoAsset(result.assets[0]);
    }
  };

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera access', 'Allow the camera to take a profile photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled && result.assets[0]) {
      await savePhotoAsset(result.assets[0]);
    }
  };

  const removePhoto = async () => {
    setSaving(true);
    try {
      const updated = await authApi.deleteAvatar();
      updateAuthUser(updated);
      setPhotoUri(null);
    } catch (err) {
      Alert.alert('Could not remove photo', extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const choosePhoto = () => {
    Alert.alert('Profile photo', 'Choose a photo, take one, or remove the current photo.', [
      { text: 'Choose from gallery', onPress: () => void pickFromLibrary() },
      { text: 'Take a photo', onPress: () => void takePhoto() },
      { text: 'Remove photo', style: 'destructive', onPress: () => void removePhoto() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSaveProfile = async () => {
    if (fullName.trim().length < 2) {
      Alert.alert('Check your name', 'Enter your full name.');
      return;
    }
    if (phone.trim().length < 7) {
      Alert.alert('Check your phone', 'Enter a phone number.');
      return;
    }
    if (!province || !district || !municipality) {
      Alert.alert('Check your address', 'Select province, district, and municipality.');
      return;
    }

    setSaving(true);
    try {
      const updated = await authApi.updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: { province, district, municipality },
      });
      updateAuthUser(updated);
      setEditing(false);
    } catch (err) {
      Alert.alert('Could not save', extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || newPassword.length < 8) {
      Alert.alert('Check password', 'Enter your current password and a new one of at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Check password', 'The new passwords do not match.');
      return;
    }

    setChangingPw(true);
    try {
      const updated = await authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      updateAuthUser(updated);
      setPwModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Password updated', 'Your password has been changed.');
    } catch (err) {
      Alert.alert('Could not update password', extractApiErrorMessage(err));
    } finally {
      setChangingPw(false);
    }
  };

  const startEdit = () => {
    setFullName(user.fullName);
    setPhone(user.phone || '');
    setProvince(user.address?.province || '');
    setDistrict(user.address?.district || '');
    setMunicipality(user.address?.municipality || '');
    setEditing(true);
  };

  const confirmLogout = () => {
    Alert.alert('Log out?', 'You can sign in again with the same account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DashboardTopBar title="Profile" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.identity}>
          <TouchableOpacity onPress={choosePhoto} accessibilityLabel="Change profile photo">
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.initials}>{initials || 'SA'}</Text>
              </View>
            )}
          </TouchableOpacity>
          <Text style={styles.name}>{user.fullName}</Text>
          <Text style={[styles.identityStatus, { color: identity.color }]}>{identity.text}</Text>
          {saving ? <ActivityIndicator style={styles.saving} color={Dash.text} /> : null}
        </View>

        {editing ? (
          <View>
            <FormField label="Full name" required value={fullName} onChangeText={setFullName} />
            <FormField
              label="Phone number"
              required
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
            <SelectModal
              label="Province"
              required
              value={province}
              placeholder="Select province"
              options={provinceOptions}
              onSelect={(val) => {
                setProvince(val);
                setDistrict('');
                setMunicipality('');
              }}
            />
            <SelectModal
              label="District"
              required
              value={district}
              placeholder="Select district"
              options={districtOptions}
              disabled={!province}
              onSelect={(val) => {
                setDistrict(val);
                setMunicipality('');
              }}
            />
            <SelectModal
              label="Municipality"
              required
              value={municipality}
              placeholder="Select municipality"
              options={municipalityOptions}
              disabled={!district}
              onSelect={setMunicipality}
            />
            <TouchableOpacity style={styles.primary} onPress={handleSaveProfile} disabled={saving}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryText}>Save</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.textBtn} onPress={() => setEditing(false)}>
              <Text style={styles.textBtnLabel}>Cancel</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            <InfoRow label="Full name" value={user.fullName} />
            <InfoRow label="Phone" value={user.phone || 'Not added'} />
            <InfoRow label="Email" value={user.email} />
            <InfoRow
              label="Address"
              value={
                user.address
                  ? `${user.address.municipality}, ${user.address.district}`
                  : 'Not added'
              }
            />
          </View>
        )}

        <TouchableOpacity style={styles.menu} onPress={() => router.push('/(user)/emergency-contacts')}>
          <Text style={styles.menuText}>Emergency contacts</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.menu} onPress={startEdit}>
          <Text style={styles.menuText}>Edit profile</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.menu} onPress={() => router.push('/(user)/verification')}>
          <Text style={styles.menuText}>Identity verification</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.menu} onPress={() => router.push('/(user)/settings')}>
          <Text style={styles.menuText}>Notification settings</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.menu} onPress={() => router.push('/(user)/settings')}>
          <Text style={styles.menuText}>Privacy settings</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.menu} onPress={() => setPwModalOpen(true)}>
          <Text style={styles.menuText}>Change password</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menu}
          onPress={() => {
            void refreshLocationAndWeather();
            Alert.alert(
              'Location',
              'SurakshaAI will ask for your location when you open the map or file a report. You can also change this in your phone settings.'
            );
          }}
        >
          <Text style={styles.menuText}>Location permission</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menu}
          onPress={() =>
            Alert.alert('Language', 'English is available. Nepali and other languages are not set up yet.')
          }
        >
          <Text style={styles.menuText}>Language</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menu}
          onPress={() =>
            setInfo({
              title: 'Help and support',
              body: 'In immediate danger call 100, 101, or 102. For account help, use identity verification on this page or ask your project administrator.',
            })
          }
        >
          <Text style={styles.menuText}>Help and support</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menu}
          onPress={() =>
            setInfo({
              title: 'Privacy policy',
              body: 'SurakshaAI uses your name, phone, email, and location only for disaster alerts, reports, and emergency help. Citizenship documents stay with administrators. Profile photos are stored as files, not inside your account record.',
            })
          }
        >
          <Text style={styles.menuText}>Privacy policy</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menu}
          onPress={() =>
            setInfo({
              title: 'Terms and conditions',
              body: 'Use SurakshaAI for real emergencies and honest reports. Do not file false incidents. Official alerts appear only after an authority checks them. SOS is not delivered to a rescue team until that service is connected.',
            })
          }
        >
          <Text style={styles.menuText}>Terms and conditions</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menu}
          onPress={() =>
            setInfo({
              title: 'About SurakshaAI',
              body: 'SurakshaAI is a disaster information app for Nepal. It helps people see verified alerts, report what they see, and keep emergency contacts close.',
            })
          }
        >
          <Text style={styles.menuText}>About SurakshaAI</Text>
          <Ionicons name="chevron-forward" size={18} color={Dash.faint} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.menu} onPress={confirmLogout}>
          <Text style={[styles.menuText, styles.logout]}>Log out</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        visible={pwModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPwModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Change password</Text>
            <PasswordField
              label="Current password"
              required
              value={currentPassword}
              onChangeText={setCurrentPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((value) => !value)}
            />
            <PasswordField
              label="New password"
              required
              placeholder="At least 8 characters"
              value={newPassword}
              onChangeText={setNewPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((value) => !value)}
            />
            <PasswordField
              label="Confirm new password"
              required
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((value) => !value)}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.secondary} onPress={() => setPwModalOpen(false)}>
                <Text style={styles.secondaryText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryInline} onPress={handleChangePassword} disabled={changingPw}>
                {changingPw ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryText}>Update</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={!!info} transparent animationType="fade" onRequestClose={() => setInfo(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{info?.title}</Text>
            <Text style={styles.infoBody}>{info?.body}</Text>
            <TouchableOpacity style={styles.primary} onPress={() => setInfo(null)}>
              <Text style={styles.primaryText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Dash.bg },
  scroll: { paddingHorizontal: 20, paddingBottom: 36 },
  identity: { alignItems: 'flex-start', paddingTop: 20, paddingBottom: 8 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: Dash.line },
  avatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Dash.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  name: { marginTop: 12, fontSize: 24, fontWeight: '700', color: Dash.text },
  identityStatus: { marginTop: 4, fontSize: 15, fontWeight: '600' },
  saving: { marginTop: 8 },
  info: {
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Dash.line,
  },
  infoLabel: { fontSize: 12, color: Dash.muted },
  infoValue: { marginTop: 2, fontSize: 16, color: Dash.text },
  menu: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Dash.line,
  },
  menuText: { fontSize: 16, color: Dash.text },
  logout: { color: Dash.red, fontWeight: '600' },
  primary: {
    marginTop: 8,
    minHeight: 52,
    borderRadius: 8,
    backgroundColor: Dash.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryInline: {
    flex: 1,
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: Dash.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  textBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textBtnLabel: { fontSize: 15, color: Dash.muted },
  secondary: {
    flex: 1,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 16, color: Dash.text },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: Dash.surface, borderRadius: 12, padding: 18 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: Dash.text, marginBottom: 8 },
  infoBody: { fontSize: 15, lineHeight: 22, color: Dash.muted, marginBottom: 12 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
});
