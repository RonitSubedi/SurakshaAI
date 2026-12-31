import React from 'react';
import { Redirect } from 'expo-router';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';

export default function UserDashboardRedirect() {
  const { user, isRestoringSession } = useAuth();

  if (isRestoringSession) return null;
  if (!user) return <Redirect href="/login" />;
  if (user.role === 'user' && user.verificationStatus === 'approved') {
    return <Redirect href="/(user)/(tabs)/home" />;
  }
  return <Redirect href={resolveDashboardRoute(user)} />;
}
