import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Dash } from '@/constants/theme';
import { useUserDashboard } from '@/context/UserDashboardContext';

interface DashboardTopBarProps {
  title?: string;
  showBack?: boolean;
}

export function DashboardTopBar({ title, showBack }: DashboardTopBarProps) {
  const router = useRouter();
  const { unreadCount } = useUserDashboard();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.navigate('/(user)/home');
  };

  return (
    <View style={styles.container}>
      <View style={styles.leftRow}>
        {showBack ? (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleBack}
            activeOpacity={0.7}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color={Dash.text} />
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
        onPress={() => router.navigate('/(user)/notifications')}
        activeOpacity={0.7}
        accessibilityLabel="Notifications"
      >
        <Ionicons name="notifications-outline" size={22} color={Dash.text} />
        {unreadCount > 0 ? (
          <View style={styles.badge} pointerEvents="none">
            <Text style={styles.badgeText}>
              {unreadCount > 9 ? '9+' : String(unreadCount)}
            </Text>
          </View>
        ) : null}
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
    color: Dash.text,
    marginLeft: 4,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Dash.red,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
});
