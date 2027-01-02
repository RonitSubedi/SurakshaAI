import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FormField, PasswordField } from '@/components/forms/FormField';
import { SelectModal } from '@/components/forms/SelectModal';
import { DashboardTopBar } from '@/components/navigation/DashboardTopBar';
import { extractApiErrorMessage } from '@/config/api';
import { NEPAL_MUNICIPALITIES, NEPAL_PROVINCES } from '@/constants/nepalLocations';
import { BrandColors, Dash } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { VerificationStatus } from '@/types/auth';
import {
  filterFullNameInput,
  filterPhoneInput,
  normalizePhone,
  validateFullName,
  validatePasswordChange,
  validatePhone,
} from '@/utils/formValidation';

function identityLabel(status: VerificationStatus): { text: string; color: string } {
  switch (status) {
    case 'approved':
      return { text: 'Verified', color: BrandColors.sensorTeal };
    case 'pending':
      return { text: 'Pending verification', color: BrandColors.alertOrange };
    case 'rejected':
      return { text: 'Rejected', color: Dash.red };
    default:
      return { text: 'Not verified', color: Dash.orange };
  }
}

export default function UserProfileScreen() {
  const router = useRouter();
  const { user, updateAuthUser, signOut } = useAuth();
  const [photoUri, setPhotoUri] = useState<string | null>(user?.avatarDataUrl || null);
  const [info, setInfo] = useState<{ title: string; body: string } | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [fullNameError, setFullNameError] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [province, setProvince] = useState(user?.address?.province || '');
  const [district, setDistrict] = useState(user?.address?.district || '');
  const [municipality, setMunicipality] = useState(user?.address?.municipality || '');

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const changePwField =
    (field: string, setter: (value: string) => void) => (value: string) => {
      setter(value);
      setPwErrors((prev) => ({
        ...prev,
        [field]: '',
        form: '',
        ...(field === 'newPassword' ? { confirmPassword: '' } : {}),
      }));
    };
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
    const nameError = validateFullName(fullName);
    setFullNameError(nameError || '');
    const nextErrors: Record<string, string> = {};
    const phoneError = validatePhone(phone);
    if (phoneError) nextErrors.phone = phoneError;
    if (!province) nextErrors.province = 'Select a province.';
    if (!district) nextErrors.district = 'Select a district.';
    if (!municipality) nextErrors.municipality = 'Select a municipality.';
    setErrors(nextErrors);
    if (nameError || Object.keys(nextErrors).length > 0) return;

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
      setErrors({ form: extractApiErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    const errors = validatePasswordChange(currentPassword, newPassword, confirmPassword);
    setPwErrors(errors);
    if (Object.keys(errors).length > 0) return;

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
      setPwErrors({ form: extractApiErrorMessage(err) });
    } finally {
      setChangingPw(false);
    }
  };

  const startEdit = () => {
    setFullName(user.fullName);
    setFullNameError('');
    setErrors({});
    setPhone(normalizePhone(user.phone || ''));
    setProvince(user.address?.province || '');
    setDistrict(user.address?.district || '');
    setMunicipality(user.address?.municipality || '');
    setEditing(true);
  };

  const confirmLogout = () => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Log out? You can sign in again with the same account.')) {
        void signOut();
      }
      return;
    }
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
          <View style={styles.identityText}>
            <Text style={styles.name}>{user.fullName}</Text>
            <Text style={[styles.identityStatus, { color: identity.color }]}>{identity.text}</Text>
            <Text style={styles.identityEmail}>{user.email}</Text>
          </View>
          {saving ? <ActivityIndicator style={styles.saving} color={BrandColors.primaryNavy} /> : null}
        </View>

        {editing ? (
          <View>
            <FormField
              label="Full name"
              required
              value={fullName}
              onChangeText={(value) => {
                const { name, error } = filterFullNameInput(value);
                setFullName(name);
                setFullNameError(error);
              }}
              autoCapitalize="words"
              error={fullNameError}
            />
            <FormField
              label="Phone number"
              required
              placeholder="98XXXXXXXX"
              value={phone}
              onChangeText={(raw) => {
                const { value, error } = filterPhoneInput(raw);
                setPhone(value);
                setErrors((prev) => ({ ...prev, phone: error }));
              }}
              keyboardType="number-pad"
              error={errors.phone}
            />
            <SelectModal
              label="Province"
              required
              value={province}
              placeholder="Select province"
              error={errors.province}
              options={provinceOptions}
              onSelect={(val) => {
                setProvince(val);
                setErrors((prev) => ({ ...prev, province: '' }));
                setDistrict('');
                setMunicipality('');
              }}
            />
            <SelectModal
              label="District"
              required
              value={district}
              placeholder="Select district"
              error={errors.district}
              options={districtOptions}
              disabled={!province}
              onSelect={(val) => {
                setDistrict(val);
                setErrors((prev) => ({ ...prev, district: '' }));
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
              error={errors.municipality}
              onSelect={(val) => {
                setMunicipality(val);
                setErrors((prev) => ({ ...prev, municipality: '' }));
              }}
            />
            {errors.form ? <Text style={styles.formError}>{errors.form}</Text> : null}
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
          <View style={styles.card}>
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

        <View style={styles.card}>
        <MenuRow icon="call-outline" label="Emergency contacts" onPress={() => router.push('/(user)/emergency-contacts')} />
        <MenuRow icon="create-outline" label="Edit profile" onPress={startEdit} />
        <MenuRow icon="shield-checkmark-outline" label="Identity verification" onPress={() => router.push('/verification-status')} />
        <MenuRow
          icon="notifications-outline"
          label="Notification settings"
          onPress={() =>
            setInfo({
              title: 'Notification settings',
              body: 'Disaster alert notifications will be managed here. Official alerts already appear on Home and Alerts.',
            })
          }
        />
        <MenuRow
          icon="lock-closed-outline"
          label="Privacy settings"
          onPress={() =>
            setInfo({
              title: 'Privacy settings',
              body: 'Your name, phone, email, and location are used only for disaster alerts, reports, and emergency help.',
            })
          }
        />
        <MenuRow icon="key-outline" label="Change password" onPress={() => {
              setPwErrors({});
              setPwModalOpen(true);
            }} />
        <MenuRow
          icon="location-outline"
          label="Location permission"
          onPress={() => {
            void Location.requestForegroundPermissionsAsync();
            Alert.alert(
              'Location',
              'SurakshaAI uses your location to show nearby disaster alerts. You can also change this in your phone settings.'
            );
          }}
        />
        <MenuRow
          icon="language-outline"
          label="Language"
          onPress={() =>
            Alert.alert('Language', 'English is available. Nepali and other languages are not set up yet.')
          }
        />
        <MenuRow
          icon="help-circle-outline"
          label="Help and support"
          onPress={() =>
            setInfo({
              title: 'Help and support',
              body: 'In immediate danger call 100, 101, or 102. For account help, use identity verification on this page or ask your project administrator.',
            })
          }
        />
        <MenuRow
          icon="document-text-outline"
          label="Privacy policy"
          onPress={() =>
            setInfo({
              title: 'Privacy policy',
              body: 'SurakshaAI uses your name, phone, email, and location only for disaster alerts, reports, and emergency help. Citizenship documents stay with administrators. Profile photos are stored as files, not inside your account record.',
            })
          }
        />
        <MenuRow
          icon="reader-outline"
          label="Terms and conditions"
          onPress={() =>
            setInfo({
              title: 'Terms and conditions',
              body: 'Use SurakshaAI for real emergencies and honest reports. Do not file false incidents. Official alerts appear only after an authority checks them. SOS is not delivered to a rescue team until that service is connected.',
            })
          }
        />
        <MenuRow
          icon="information-circle-outline"
          label="About SurakshaAI"
          onPress={() =>
            setInfo({
              title: 'About SurakshaAI',
              body: 'SurakshaAI is a disaster information app for Nepal. It helps people see verified alerts, report what they see, and keep emergency contacts close.',
            })
          }
        />
        <MenuRow icon="log-out-outline" label="Log out" danger onPress={confirmLogout} />
        </View>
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
              onChangeText={changePwField('currentPassword', setCurrentPassword)}
              error={pwErrors.currentPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((value) => !value)}
            />
            <PasswordField
              label="New password"
              required
              placeholder="Min 8 chars, letters & numbers"
              value={newPassword}
              onChangeText={changePwField('newPassword', setNewPassword)}
              error={pwErrors.newPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((value) => !value)}
            />
            <PasswordField
              label="Confirm new password"
              required
              value={confirmPassword}
              onChangeText={changePwField('confirmPassword', setConfirmPassword)}
              error={pwErrors.confirmPassword}
              visible={showPw}
              onToggleVisible={() => setShowPw((value) => !value)}
            />
            {pwErrors.form ? <Text style={styles.formError}>{pwErrors.form}</Text> : null}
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

function MenuRow({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <TouchableOpacity style={styles.menu} onPress={onPress}>
      <View style={[styles.menuIcon, danger && styles.menuIconDanger]}>
        <Ionicons name={icon} size={18} color={danger ? Dash.red : BrandColors.primaryNavy} />
      </View>
      <Text style={[styles.menuText, danger && styles.logout]}>{label}</Text>
      {danger ? null : (
        <Ionicons name="chevron-forward" size={18} color={BrandColors.textSecondary} />
      )}
    </TouchableOpacity>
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
  formError: { color: '#DC2626', fontSize: 12, fontWeight: '600', marginBottom: 10 },
  safe: { flex: 1, backgroundColor: '#F4F7FB' },
  scroll: { paddingHorizontal: 20, paddingBottom: 36 },
  identity: {
    marginTop: 16,
    marginBottom: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6EEF5',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  identityText: { flex: 1 },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E8F4F7',
    borderWidth: 2,
    borderColor: BrandColors.sensorTeal,
  },
  avatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: BrandColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  name: { fontSize: 22, fontWeight: '700', color: BrandColors.primaryNavy },
  identityStatus: { marginTop: 4, fontSize: 14, fontWeight: '700' },
  identityEmail: { marginTop: 2, fontSize: 13, color: BrandColors.textSecondary },
  saving: { marginTop: 8 },
  card: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6EEF5',
  },
  info: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6EEF5',
  },
  infoLabel: { fontSize: 12, fontWeight: '700', color: BrandColors.textSecondary },
  infoValue: { marginTop: 2, fontSize: 16, color: BrandColors.primaryNavy },
  menu: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6EEF5',
  },
  menuIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#E8F4F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconDanger: { backgroundColor: Dash.redSoft },
  menuText: { flex: 1, fontSize: 16, fontWeight: '600', color: BrandColors.primaryNavy },
  logout: { color: Dash.red, fontWeight: '700' },
  primary: {
    marginTop: 8,
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: BrandColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryInline: {
    flex: 1,
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: BrandColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  textBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textBtnLabel: { fontSize: 15, color: BrandColors.textSecondary },
  secondary: {
    flex: 1,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Dash.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 16, fontWeight: '700', color: BrandColors.primaryNavy },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: Dash.surface, borderRadius: 12, padding: 18 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: BrandColors.primaryNavy, marginBottom: 8 },
  infoBody: { fontSize: 15, lineHeight: 22, color: BrandColors.textSecondary, marginBottom: 12 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
});
