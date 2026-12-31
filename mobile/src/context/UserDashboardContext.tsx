import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as Location from 'expo-location';
import { extractApiErrorMessage } from '@/config/api';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { userAlertsApi } from '@/services/alerts/userAlertsApi';
import { SafetyStatus } from '@/types/auth';
import { DisasterAlert, UserLocationSnapshot } from '@/types/dashboard';

const DISTRICT_COORDINATES: Record<string, { lat: number; lng: number }> = {
  Kathmandu: { lat: 27.7172, lng: 85.324 },
  Lalitpur: { lat: 27.6588, lng: 85.3247 },
  Bhaktapur: { lat: 27.671, lng: 85.4298 },
  Sunsari: { lat: 26.6646, lng: 87.2718 },
  Morang: { lat: 26.4525, lng: 87.2718 },
  Kaski: { lat: 28.2096, lng: 83.9856 },
  Chitwan: { lat: 27.5291, lng: 84.3542 },
  Rupandehi: { lat: 27.6866, lng: 83.4323 },
  Banke: { lat: 28.05, lng: 81.6167 },
  Kailali: { lat: 28.7052, lng: 80.5898 },
  Surkhet: { lat: 28.5983, lng: 81.6347 },
  Sindhupalchok: { lat: 27.7889, lng: 85.8992 },
};

interface UserDashboardContextValue {
  alerts: DisasterAlert[];
  location: UserLocationSnapshot;
  loadingLocation: boolean;
  loadError: string | null;
  refreshAlerts: () => Promise<void>;
  updateSafetyStatus: (status: SafetyStatus, note?: string) => Promise<void>;
}

const UserDashboardContext = createContext<UserDashboardContextValue | null>(null);

export function UserDashboardProvider({ children }: { children: React.ReactNode }) {
  const { user, updateAuthUser } = useAuth();
  const districtName = user?.address?.district || 'Kathmandu';
  const districtCoord = DISTRICT_COORDINATES[districtName] || DISTRICT_COORDINATES.Kathmandu;
  const fallbackLocationLabel = user?.address
    ? `${user.address.municipality}, ${user.address.district}`
    : 'Kathmandu Valley, Nepal';

  const [location, setLocation] = useState<UserLocationSnapshot>({
    latitude: districtCoord.lat,
    longitude: districtCoord.lng,
    label: fallbackLocationLabel,
    source: 'district_fallback',
  });
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [alerts, setAlerts] = useState<DisasterAlert[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshLocation = useCallback(async () => {
    setLoadingLocation(true);
    let next: UserLocationSnapshot = {
      latitude: districtCoord.lat,
      longitude: districtCoord.lng,
      label: fallbackLocationLabel,
      source: 'district_fallback',
    };
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        next = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
          source: 'gps',
        };
      }
    } catch {
      next = {
        latitude: districtCoord.lat,
        longitude: districtCoord.lng,
        label: fallbackLocationLabel,
        source: 'district_fallback',
      };
    }
    setLocation(next);
    setLoadingLocation(false);
  }, [districtCoord.lat, districtCoord.lng, fallbackLocationLabel]);

  const refreshAlerts = useCallback(async () => {
    if (!user || user.role !== 'user' || user.verificationStatus !== 'approved') {
      setAlerts([]);
      return;
    }
    try {
      setAlerts(await userAlertsApi.listAlerts());
      setLoadError(null);
    } catch (err) {
      setLoadError(extractApiErrorMessage(err));
      throw err;
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshLocation();
      void refreshAlerts().catch(() => undefined);
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshAlerts, refreshLocation]);

  const updateSafetyStatus = useCallback(
    async (status: SafetyStatus, note?: string) => {
      const updatedUser = await authApi.updateSafetyStatus(status, note || location.label);
      updateAuthUser(updatedUser);
    },
    [location.label, updateAuthUser]
  );

  return (
    <UserDashboardContext.Provider
      value={{
        alerts,
        location,
        loadingLocation,
        loadError,
        refreshAlerts,
        updateSafetyStatus,
      }}
    >
      {children}
    </UserDashboardContext.Provider>
  );
}

export function useUserDashboard(): UserDashboardContextValue {
  const ctx = useContext(UserDashboardContext);
  if (!ctx) {
    throw new Error('useUserDashboard must be used inside UserDashboardProvider');
  }
  return ctx;
}
