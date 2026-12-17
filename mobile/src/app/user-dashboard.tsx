import React from 'react';
import { Redirect } from 'expo-router';
import { resolveDashboardRoute, useAuth } from '@/context/AuthContext';

export default function UserDashboardRedirect() {
  const { user } = useAuth();

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (user.role === 'user' && user.verificationStatus === 'approved') {
    return <Redirect href="/(user)/home" />;
  }

  if (user.role === 'user') {
    return <Redirect href="/verification-status" />;
  }

  return <Redirect href={resolveDashboardRoute(user)} />;
}
