import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import * as Location from 'expo-location';
import axios from 'axios';
import { DISTRICT_COORDINATES } from '@/data/sampleDisasterData';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authentication/authApi';
import { userAlertsApi } from '@/services/alerts/userAlertsApi';
import { SafetyStatus } from '@/types/auth';
import {
  AppNotification,
  ChatMessage,
  DisasterAlert,
  DisasterCategory,
  DisasterReportItem,
  EmergencyServicePin,
  SafeShelter,
  SosRequest,
  UserLocationSnapshot,
  WeatherSnapshot,
} from '@/types/dashboard';

export type MapFocusTarget =
  | { kind: 'alert'; id: string }
  | { kind: 'shelter'; id: string }
  | null;

interface UserDashboardContextValue {
  alerts: DisasterAlert[];
  shelters: SafeShelter[];
  emergencyServices: EmergencyServicePin[];
  reports: DisasterReportItem[];
  activeSos: SosRequest | null;
  chatMessages: ChatMessage[];
  notifications: AppNotification[];
  unreadCount: number;
  location: UserLocationSnapshot;
  loadingLocation: boolean;
  weather: WeatherSnapshot;
  loadingWeather: boolean;
  mapFocus: MapFocusTarget;
  setMapFocus: (target: MapFocusTarget) => void;
  refreshLocationAndWeather: () => Promise<UserLocationSnapshot>;
  updateSafetyStatus: (status: SafetyStatus, note?: string) => Promise<void>;
  submitReport: (
    report: Omit<DisasterReportItem, 'id' | 'reportedAt' | 'reviewStatus' | 'savedLocally'>
  ) => DisasterReportItem;
  submitSosPreview: (payload: {
    emergencyType: DisasterCategory;
    description: string;
  }) => SosRequest;
  advanceSosPreviewStatus: () => void;
  clearSosPreview: () => void;
  sendChatMessage: (text: string) => void;
  refreshAlerts: () => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  calculateDistanceKm: (lat: number, lng: number) => number;
}

const UserDashboardContext = createContext<UserDashboardContextValue | null>(null);

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function weatherCodeToLabel(code?: number): string {
  if (code === undefined) return 'Observed Conditions';
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Foggy / Haze';
  if (code <= 67) return 'Rainy';
  if (code <= 77) return 'Snow / Sleet';
  if (code <= 82) return 'Rain Showers';
  return 'Thunderstorm';
}

export function UserDashboardProvider({ children }: { children: React.ReactNode }) {
  const { user, updateAuthUser } = useAuth();

  const districtName = user?.address?.district || 'Kathmandu';
  const districtCoord =
    DISTRICT_COORDINATES[districtName] || DISTRICT_COORDINATES.Kathmandu;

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

  const [weather, setWeather] = useState<WeatherSnapshot>({
    available: false,
    conditionLabel: 'Weather API checking...',
    locationLabel: districtName,
  });
  const [loadingWeather, setLoadingWeather] = useState(false);

  const [alerts, setAlerts] = useState<DisasterAlert[]>([]);
  const [reports, setReports] = useState<DisasterReportItem[]>([]);
  const [activeSos, setActiveSos] = useState<SosRequest | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [mapFocus, setMapFocus] = useState<MapFocusTarget>(null);

  const fetchWeatherForCoords = useCallback(
    async (lat: number, lng: number, label: string) => {
      setLoadingWeather(true);
      try {
        const res = await axios.get('https://api.open-meteo.com/v1/forecast', {
          params: {
            latitude: lat,
            longitude: lng,
            current: 'temperature_2m,wind_speed_10m,weather_code',
          },
          timeout: 6000,
        });
        const current = res.data?.current;
        if (current && typeof current.temperature_2m === 'number') {
          setWeather({
            available: true,
            temperatureC: Math.round(current.temperature_2m),
            windKmh: Math.round(current.wind_speed_10m || 0),
            conditionLabel: weatherCodeToLabel(current.weather_code),
            locationLabel: label,
          });
        } else {
          setWeather({
            available: false,
            conditionLabel: 'Weather API unavailable',
            locationLabel: label,
          });
        }
      } catch {
        setWeather({
          available: false,
          conditionLabel: 'Weather service unavailable offline',
          locationLabel: label,
        });
      } finally {
        setLoadingWeather(false);
      }
    },
    []
  );

  const refreshLocationAndWeather = useCallback(async () => {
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
    return next;
  }, [districtCoord.lat, districtCoord.lng, fallbackLocationLabel, fetchWeatherForCoords]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshLocationAndWeather();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshLocationAndWeather]);

  const refreshAlerts = useCallback(async () => {
    if (!user || user.role !== 'user' || user.verificationStatus !== 'approved') {
      setAlerts([]);
      return;
    }
    const nextAlerts = await userAlertsApi.listAlerts();
    setAlerts(nextAlerts);
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshAlerts().catch(() => undefined);
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshAlerts]);

  const updateSafetyStatus = useCallback(
    async (status: SafetyStatus, note?: string) => {
      const updatedUser = await authApi.updateSafetyStatus(
        status,
        note || location.label
      );
      updateAuthUser(updatedUser);
      setNotifications((prev) => [
        {
          id: `notif-safety-${Date.now()}`,
          category: 'Safety',
          title: status === 'safe' ? 'You marked yourself safe' : 'You asked for help',
          body: `Your status was saved. Location note: ${location.label}.`,
          timestamp: 'Just now',
          read: false,
          targetRoute: '/(user)/sos',
        },
        ...prev,
      ]);
    },
    [location.label, updateAuthUser]
  );

  const submitReport = useCallback(
    (
      input: Omit<DisasterReportItem, 'id' | 'reportedAt' | 'reviewStatus' | 'savedLocally'>
    ): DisasterReportItem => {
      const item: DisasterReportItem = {
        ...input,
        id: `rep-${Date.now()}`,
        reportedAt: new Date().toLocaleString(),
        reviewStatus: 'Pending',
        savedLocally: true,
      };
      setReports((prev) => [item, ...prev]);
      setNotifications((prev) => [
        {
          id: `notif-rep-${Date.now()}`,
          category: 'Report',
          title: 'Report saved on this phone',
          body: `${item.type} report saved. It has not been sent for review yet.`,
          timestamp: 'Just now',
          read: false,
          targetRoute: '/(user)/report',
        },
        ...prev,
      ]);
      return item;
    },
    []
  );

  const submitSosPreview = useCallback(
    ({
      emergencyType,
      description,
    }: {
      emergencyType: DisasterCategory;
      description: string;
    }): SosRequest => {
      const sos: SosRequest = {
        id: `SOS-${String(Date.now()).slice(-5)}`,
        emergencyType,
        description: description.trim(),
        locationText: location.label,
        latitude: location.latitude,
        longitude: location.longitude,
        status: 'Pending',
        createdAt: new Date().toLocaleTimeString(),
      };
      setActiveSos(sos);
      setNotifications((prev) => [
        {
          id: `notif-sos-${Date.now()}`,
          category: 'SOS',
          title: 'SOS saved on this phone',
          body: `${emergencyType} request saved. It has not been sent to a rescue team.`,
          timestamp: 'Just now',
          read: false,
          targetRoute: '/(user)/sos',
        },
        ...prev,
      ]);
      return sos;
    },
    [location]
  );

  const advanceSosPreviewStatus = useCallback(() => {
    setActiveSos((prev) => {
      if (!prev) return prev;
      if (prev.status === 'Pending') {
        return { ...prev, status: 'Received' };
      }
      if (prev.status === 'Received') {
        const assigned = {
          name: 'Bikram Thapa (Sample)',
          organization: 'Nepal Red Cross Society',
          designation: 'Field Rescue Officer',
          badgeVerified: true,
        };
        setChatMessages((msgs) =>
          msgs.length > 0
            ? msgs
            : [
                {
                  id: `msg-sys-${Date.now()}`,
                  sender: 'system',
                  text: 'Authorized Rescuer Bikram Thapa assigned to your SOS preview.',
                  timestamp: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                  status: 'Read',
                },
                {
                  id: `msg-rsc-${Date.now() + 1}`,
                  sender: 'rescuer',
                  text: 'Hello, I have received your SOS location preview. Please stay in a clear area and share any injuries or hazards nearby.',
                  timestamp: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                  status: 'Delivered',
                },
              ]
        );
        setNotifications((notifs) => [
          {
            id: `notif-assign-${Date.now()}`,
            category: 'Rescuer',
            title: 'Rescuer Assigned (Preview)',
            body: 'Authorized Rescuer Bikram Thapa is available in Chat.',
            timestamp: 'Just now',
            read: false,
            targetRoute: '/(user)/chat',
          },
          ...notifs,
        ]);
        return {
          ...prev,
          status: 'Responder Assigned',
          assignedRescuer: assigned,
        };
      }
      if (prev.status === 'Responder Assigned') {
        return { ...prev, status: 'Resolved' };
      }
      return prev;
    });
  }, []);

  const clearSosPreview = useCallback(() => {
    setActiveSos(null);
    setChatMessages([]);
  }, []);

  const sendChatMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    setChatMessages((prev) => [
      ...prev,
      {
        id: `msg-user-${Date.now()}`,
        sender: 'user',
        text: trimmed,
        timestamp: now,
        status: 'Sent',
      },
    ]);
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const calculateDistanceKm = useCallback(
    (lat: number, lng: number) =>
      Number(haversineKm(location.latitude, location.longitude, lat, lng).toFixed(1)),
    [location.latitude, location.longitude]
  );

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <UserDashboardContext.Provider
      value={{
        alerts,
        shelters: [],
        emergencyServices: [],
        reports,
        activeSos,
        chatMessages,
        notifications,
        unreadCount,
        location,
        loadingLocation,
        weather,
        loadingWeather,
        mapFocus,
        setMapFocus,
        refreshLocationAndWeather,
        updateSafetyStatus,
        submitReport,
        submitSosPreview,
        advanceSosPreviewStatus,
        clearSosPreview,
        sendChatMessage,
        refreshAlerts,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotifications,
        calculateDistanceKm,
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
