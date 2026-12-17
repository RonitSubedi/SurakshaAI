import '@/global.css';
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/context/AuthContext';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            contentStyle: { backgroundColor: '#FFFFFF' },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="signup" />
          <Stack.Screen name="auth-screen" />
          <Stack.Screen name="forgot-password" />
          <Stack.Screen name="register-user" />
          <Stack.Screen name="register-rescuer" />
          <Stack.Screen name="guest-portal" />
          <Stack.Screen name="verification-status" />
          <Stack.Screen name="(user)" />
          <Stack.Screen name="user-dashboard" />
          <Stack.Screen name="rescuer-dashboard" />
          <Stack.Screen name="admin-dashboard" />
          <Stack.Screen name="admin-application/[id]" />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
