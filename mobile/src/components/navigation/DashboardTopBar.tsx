import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { BrandColors, Dash } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';

interface DashboardTopBarProps {
  title?: string;
  showBack?: boolean;
}

export function DashboardTopBar({ title, showBack }: DashboardTopBarProps) {
  const router = useRouter();
  const { signOut } = useAuth();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.navigate('/(user)/(tabs)/home');
  };

  return (
    <View style={styles.container}>
      <View style={styles.leftRow}>
        {showBack ? (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleBack}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color={BrandColors.primaryNavy} />
          </TouchableOpacity>
        ) : (
          <Image
            source={require('@/assets/images/header-logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        )}
        {title ? (
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
      </View>
      <TouchableOpacity
        style={styles.iconBtn}
        onPress={() => void signOut()}
        accessibilityLabel="Log out"
      >
        <Ionicons name="log-out-outline" size={22} color={BrandColors.primaryNavy} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: Dash.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Dash.line,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  logo: {
    width: 132,
    height: 32,
    marginLeft: 6,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
    marginLeft: 4,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
