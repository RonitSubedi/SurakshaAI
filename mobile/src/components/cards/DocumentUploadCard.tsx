import React, { useState } from 'react';
import {
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { BrandColors } from '@/constants/theme';
import { PickedDocumentAsset } from '@/types/auth';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

interface DocumentUploadCardProps {
  title: string;
  subtitle: string;
  value: PickedDocumentAsset | null;
  onChange: (asset: PickedDocumentAsset | null) => void;
  required?: boolean;
  error?: string;
}

export function DocumentUploadCard({
  title,
  subtitle,
  value,
  onChange,
  required,
  error,
}: DocumentUploadCardProps) {
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handlePickedAsset = (asset: ImagePicker.ImagePickerAsset) => {
    setUploadError(null);

    if (asset.fileSize && asset.fileSize > MAX_FILE_SIZE_BYTES) {
      setUploadError('Image exceeds 5 MB limit. Please select a smaller photograph.');
      return;
    }

    const rawMime = asset.mimeType || 'image/jpeg';
    const normalizedMime = rawMime.toLowerCase();
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

    if (!allowed.includes(normalizedMime)) {
      setUploadError('Unsupported image format. Please choose JPEG, PNG, or WEBP.');
      return;
    }

    const fileName =
      asset.fileName ||
      `doc_${Date.now()}.${normalizedMime.includes('png') ? 'png' : 'jpg'}`;

    onChange({
      uri: asset.uri,
      name: fileName,
      mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
      fileSize: asset.fileSize,
    });
  };

  const pickFromGallery = async () => {
    try {
      setUploadError(null);
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Required',
          'Please allow photo library access in Settings to select your document.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
      });

      if (!result.canceled && result.assets?.[0]) {
        handlePickedAsset(result.assets[0]);
      }
    } catch {
      setUploadError('Failed to open photo gallery. Please try again.');
    }
  };

  const captureWithCamera = async () => {
    try {
      setUploadError(null);
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera Permission Required',
          'Please allow camera access in Settings to photograph your document.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
      });

      if (!result.canceled && result.assets?.[0]) {
        handlePickedAsset(result.assets[0]);
      }
    } catch {
      setUploadError('Camera unavailable on this device. Try selecting from gallery.');
    }
  };

  const displayError = uploadError || error;
  const sizeKb = value?.fileSize ? `${Math.round(value.fileSize / 1024)} KB` : 'Ready';

  return (
    <View style={[styles.card, displayError ? styles.cardError : null]}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>
            {title}
            {required ? <Text style={styles.required}> *</Text> : null}
          </Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        {value ? (
          <View style={styles.attachedPill}>
            <Ionicons name="checkmark-circle" size={14} color="#15803D" />
            <Text style={styles.attachedText}>Attached</Text>
          </View>
        ) : null}
      </View>

      {value ? (
        <View style={styles.previewSection}>
          <Image
            source={{ uri: value.uri }}
            style={styles.previewImage}
            resizeMode="cover"
          />
          <View style={styles.previewMeta}>
            <Text style={styles.fileName} numberOfLines={1}>
              {value.name}
            </Text>
            <Text style={styles.fileMeta}>{sizeKb}</Text>
          </View>
          <View style={styles.previewActions}>
            <TouchableOpacity
              style={styles.replaceBtn}
              onPress={pickFromGallery}
              activeOpacity={0.75}
            >
              <Ionicons name="swap-horizontal" size={15} color={BrandColors.primaryNavy} />
              <Text style={styles.replaceText}>Replace (Gallery)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.replaceBtn}
              onPress={captureWithCamera}
              activeOpacity={0.75}
            >
              <Ionicons name="camera-outline" size={15} color={BrandColors.primaryNavy} />
              <Text style={styles.replaceText}>Retake</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.removeBtn}
              onPress={() => {
                setUploadError(null);
                onChange(null);
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="trash-outline" size={15} color="#DC2626" />
              <Text style={styles.removeText}>Remove</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.uploadButtons}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={captureWithCamera}
            activeOpacity={0.8}
          >
            <Ionicons name="camera" size={20} color={BrandColors.sensorTeal} />
            <Text style={styles.actionText}>Use Camera</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={pickFromGallery}
            activeOpacity={0.8}
          >
            <Ionicons name="images" size={20} color={BrandColors.primaryNavy} />
            <Text style={styles.actionText}>Choose Gallery</Text>
          </TouchableOpacity>
        </View>
      )}

      {displayError ? <Text style={styles.errorText}>{displayError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  cardError: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  titleBlock: {
    flex: 1,
    paddingRight: 8,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  required: {
    color: BrandColors.alertOrange,
  },
  subtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  attachedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  attachedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  uploadButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  actionText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  previewSection: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  previewImage: {
    width: '100%',
    height: 160,
    backgroundColor: '#E2E8F0',
  },
  previewMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  fileName: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: BrandColors.primaryNavy,
    marginRight: 8,
  },
  fileMeta: {
    fontSize: 11,
    color: '#64748B',
  },
  previewActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 10,
  },
  replaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  replaceText: {
    fontSize: 11,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  removeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  errorText: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: '600',
    color: '#DC2626',
  },
});
