import React, { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';
import { UserDashboardProvider } from '@/context/UserDashboardContext';

function UserGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isRestoringSession } = useAuth();

  useEffect(() => {
    if (isRestoringSession) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'user' || user.verificationStatus !== 'approved') {
      router.replace(resolveDashboardRoute(user));
    }
  }, [user, isRestoringSession, router]);

  if (
    isRestoringSession ||
    !user ||
    user.role !== 'user' ||
    user.verificationStatus !== 'approved'
  ) {
    return null;
  }

  return <>{children}</>;
}

export default function UserLayout() {
  return (
    <UserDashboardProvider>
      <UserGate>
        <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="emergency-contacts" />
        </Stack>
      </UserGate>
    </UserDashboardProvider>
  );
}
