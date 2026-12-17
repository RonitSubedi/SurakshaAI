import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Href, useRouter } from 'expo-router';
import {
  registerSessionExpiredHandler,
  tokenStorage,
} from '@/config/api';
import { authApi } from '@/services/authentication/authApi';
import { AuthUser } from '@/types/auth';

export function resolveDashboardRoute(user: AuthUser): Href {
  if (user.role === 'admin') {
    return '/admin-dashboard';
  }
  if (user.role === 'user' && user.verificationStatus === 'approved') {
    return '/(user)/home';
  }
  if (user.role === 'rescuer' && user.verificationStatus === 'approved') {
    return '/rescuer-dashboard';
  }
  // Pending user (Restricted User Dashboard), pending rescuer (Verification Status),
  // or rejected / resubmission_required applicant:
  return '/verification-status';
}

interface AuthContextValue {
  user: AuthUser | null;
  isGuest: boolean;
  isRestoringSession: boolean;
  signIn: (email: string, password: string, rememberMe: boolean) => Promise<AuthUser>;
  applyAuthenticatedSession: (
    user: AuthUser,
    accessToken: string,
    refreshToken: string
  ) => Promise<void>;
  updateAuthUser: (nextUser: AuthUser) => void;
  refreshProfile: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
  continueAsGuest: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [isRestoringSession, setIsRestoringSession] = useState(true);

  const handleForcedExpire = useCallback(() => {
    setUser(null);
    setIsGuest(false);
    router.replace('/login');
  }, [router]);

  useEffect(() => {
    registerSessionExpiredHandler(handleForcedExpire);
  }, [handleForcedExpire]);

  useEffect(() => {
    let mounted = true;

    async function restoreSession() {
      try {
        const [accessToken, refreshToken] = await Promise.all([
          tokenStorage.getAccessToken(),
          tokenStorage.getRefreshToken(),
        ]);

        if (!accessToken && !refreshToken) {
          return;
        }

        const currentUser = await authApi.getMe();
        if (mounted) {
          setUser(currentUser);
          setIsGuest(false);
        }
      } catch {
        await tokenStorage.clearTokens();
        if (mounted) {
          setUser(null);
        }
      } finally {
        if (mounted) {
          setIsRestoringSession(false);
        }
      }
    }

    restoreSession();
    return () => {
      mounted = false;
    };
  }, []);

  const applyAuthenticatedSession = useCallback(
    async (
      nextUser: AuthUser,
      accessToken: string,
      refreshToken: string
    ): Promise<void> => {
      await tokenStorage.saveTokens(accessToken, refreshToken);
      setUser(nextUser);
      setIsGuest(false);
    },
    []
  );

  const signIn = useCallback(
    async (
      identifier: string,
      password: string,
      rememberMe: boolean
    ): Promise<AuthUser> => {
      const cleaned = identifier.includes('@')
        ? identifier.trim().toLowerCase()
        : identifier.trim();
      const result = await authApi.login(cleaned, password);
      await tokenStorage.saveTokens(result.accessToken, result.refreshToken);
      await tokenStorage.saveRememberedEmail(cleaned, rememberMe);
      setUser(result.user);
      setIsGuest(false);
      return result.user;
    },
    []
  );

  const updateAuthUser = useCallback((nextUser: AuthUser) => {
    setUser(nextUser);
  }, []);

  const refreshProfile = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const freshUser = await authApi.getMe();
      setUser(freshUser);
      return freshUser;
    } catch {
      return null;
    }
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    try {
      const refreshToken = await tokenStorage.getRefreshToken();
      await authApi.logout(refreshToken);
    } catch {
      // Clear local session even if server is unreachable
    } finally {
      await tokenStorage.clearTokens();
      setUser(null);
      setIsGuest(false);
      router.replace('/login');
    }
  }, [router]);

  const continueAsGuest = useCallback(() => {
    setUser(null);
    setIsGuest(true);
    router.push('/guest-portal');
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isGuest,
        isRestoringSession,
        signIn,
        applyAuthenticatedSession,
        updateAuthUser,
        refreshProfile,
        signOut,
        continueAsGuest,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
