import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import { BrandColors, Dash } from '@/constants/theme';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';
import { UserDashboardProvider } from '@/context/UserDashboardContext';

function UserTabsShell() {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'user') {
      router.replace(resolveDashboardRoute(user));
    }
  }, [user, router]);

  if (!user || user.role !== 'user') {
    return null;
  }

  return (
    <View style={styles.container}>
      <Tabs
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: BrandColors.primaryNavy,
          lazy: true,
          freezeOnBlur: true,
          tabBarInactiveTintColor: BrandColors.textSecondary,
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.tabLabel,
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="home-outline" size={size} color={color as string} />
            ),
          }}
        />
        <Tabs.Screen
          name="alerts"
          options={{
            title: 'Alerts',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="warning-outline" size={size} color={color as string} />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}

export default function UserLayout() {
  return (
    <UserDashboardProvider>
      <UserTabsShell />
    </UserDashboardProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  tabBar: {
    backgroundColor: Dash.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Dash.line,
    height: Platform.OS === 'ios' ? 84 : 64,
    paddingBottom: Platform.OS === 'ios' ? 24 : 8,
    paddingTop: 6,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
