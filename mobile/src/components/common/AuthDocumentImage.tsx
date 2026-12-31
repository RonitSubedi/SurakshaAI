import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '@/config/api';
import { BrandColors } from '@/constants/theme';

interface AuthDocumentImageProps {
  uri: string;
  label: string;
  mimeType: string;
  originalFileName: string;
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

export function AuthDocumentImage({
  uri,
  label,
  mimeType,
  originalFileName,
}: AuthDocumentImageProps) {
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    setPreviewUri(null);

    if (mimeType === 'application/pdf') {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    apiClient
      .get(uri, { responseType: 'arraybuffer' })
      .then((res) => {
        if (!active) return;
        const mime = String(res.headers['content-type'] || mimeType).split(';')[0];
        setPreviewUri(bytesToDataUrl(new Uint8Array(res.data as ArrayBuffer), mime));
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [uri, mimeType]);

  const isPdf = mimeType === 'application/pdf';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.fileName} numberOfLines={1}>
          {originalFileName}
        </Text>
      </View>

      {isPdf ? (
        <View style={styles.pdfBox}>
          <Ionicons name="document-text" size={32} color={BrandColors.primaryNavy} />
          <Text style={styles.pdfTitle}>PDF Authorization Document</Text>
          <Text style={styles.pdfSub}>
            Stored in private encrypted directory ({originalFileName})
          </Text>
        </View>
      ) : loading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator color={BrandColors.sensorTeal} />
        </View>
      ) : !previewUri || failed ? (
        <View style={styles.loaderBox}>
          <Ionicons name="lock-closed" size={24} color="#64748B" />
          <Text style={styles.errorText}>
            Unable to load protected document preview.
          </Text>
        </View>
      ) : (
        <Image
          source={{ uri: previewUri }}
          style={styles.image}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  fileName: {
    fontSize: 11,
    color: '#64748B',
    maxWidth: '55%',
  },
  image: {
    width: '100%',
    height: 210,
    backgroundColor: '#F1F5F9',
  },
  loaderBox: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
  },
  pdfBox: {
    padding: 20,
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
  },
  pdfTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  pdfSub: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 11,
    color: '#64748B',
  },
});
