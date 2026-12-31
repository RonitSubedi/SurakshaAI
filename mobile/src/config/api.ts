import axios, { AxiosError, InternalAxiosRequestConfig, isAxiosError } from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SECURE_KEYS = {
  ACCESS_TOKEN: 'surakshaai_access_token',
  REFRESH_TOKEN: 'surakshaai_refresh_token',
  REMEMBERED_EMAIL: 'surakshaai_remembered_email',
  REMEMBER_ME: 'surakshaai_remember_me',
} as const;

function readConfiguredPort(configured: string): string {
  const portMatch = configured.match(/:(\d+)$/);
  return portMatch ? portMatch[1] : '5000';
}

function isPrivateLanHost(host: string): boolean {
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host);
}

function resolveApiBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  const port = readConfiguredPort(configured);
  const isRemoteProductionUrl = configured.startsWith('https://');

  // Expo web runs in the browser on the same computer as the API during local development.
  // A LAN address is required for physical devices, but the browser should call localhost.
  if (Platform.OS === 'web' && typeof window !== 'undefined' && !isRemoteProductionUrl) {
    const pageHost = window.location.hostname;
    if (pageHost === 'localhost' || pageHost === '127.0.0.1') {
      return `http://localhost:${port}`;
    }
    if (isPrivateLanHost(pageHost)) {
      return `http://${pageHost}:${port}`;
    }
  }

  // In Expo Go / dev mode, extract the laptop's active LAN IP from Expo's hostUri
  // so switching between home, college, and office Wi-Fi works without editing .env.
  if (__DEV__ && Platform.OS !== 'web' && !isRemoteProductionUrl) {
    const hostUri = Constants.expoConfig?.hostUri;
    const host = hostUri?.split(':')[0];
    const isIpv4 = Boolean(host && /^\d{1,3}(\.\d{1,3}){3}$/.test(host));
    if (host && isIpv4 && host !== '127.0.0.1') {
      return `http://${host}:${port}`;
    }
  }

  return configured || 'http://localhost:5000';
}

export const API_BASE_URL = resolveApiBaseUrl();

// Web fallback (SecureStore is native-only on iOS/Android)
async function setStorageItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore web storage failure
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getStorageItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function deleteStorageItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const tokenStorage = {
  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      setStorageItem(SECURE_KEYS.ACCESS_TOKEN, accessToken),
      setStorageItem(SECURE_KEYS.REFRESH_TOKEN, refreshToken),
    ]);
  },
  async getAccessToken(): Promise<string | null> {
    return getStorageItem(SECURE_KEYS.ACCESS_TOKEN);
  },
  async getRefreshToken(): Promise<string | null> {
    return getStorageItem(SECURE_KEYS.REFRESH_TOKEN);
  },
  async clearTokens(): Promise<void> {
    await Promise.all([
      deleteStorageItem(SECURE_KEYS.ACCESS_TOKEN),
      deleteStorageItem(SECURE_KEYS.REFRESH_TOKEN),
    ]);
  },
  async saveRememberedEmail(email: string, remember: boolean): Promise<void> {
    if (remember) {
      await Promise.all([
        setStorageItem(SECURE_KEYS.REMEMBERED_EMAIL, email),
        setStorageItem(SECURE_KEYS.REMEMBER_ME, 'true'),
      ]);
    } else {
      await Promise.all([
        deleteStorageItem(SECURE_KEYS.REMEMBERED_EMAIL),
        deleteStorageItem(SECURE_KEYS.REMEMBER_ME),
      ]);
    }
  },
  async getRememberedLogin(): Promise<{ email: string; rememberMe: boolean }> {
    const [email, flag] = await Promise.all([
      getStorageItem(SECURE_KEYS.REMEMBERED_EMAIL),
      getStorageItem(SECURE_KEYS.REMEMBER_ME),
    ]);
    return {
      email: email || '',
      rememberMe: flag === 'true',
    };
  },
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    Accept: 'application/json',
  },
});

let isRefreshing = false;
let refreshSubscribers: ((token: string | null) => void)[] = [];
let onSessionExpiredCallback: (() => void) | null = null;

export function registerSessionExpiredHandler(handler: () => void): void {
  onSessionExpiredCallback = handler;
}

function subscribeTokenRefresh(cb: (token: string | null) => void) {
  refreshSubscribers.push(cb);
}

function notifyRefreshSubscribers(token: string | null) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await tokenStorage.getAccessToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    const status = error.response?.status;
    const url = originalRequest?.url || '';

    const isAuthRoute =
      url.includes('/api/auth/login') ||
      url.includes('/api/auth/refresh') ||
      url.includes('/api/auth/register');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthRoute) {
      originalRequest._retry = true;

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          subscribeTokenRefresh((newToken) => {
            if (!newToken) {
              reject(error);
              return;
            }
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
            }
            resolve(apiClient(originalRequest));
          });
        });
      }

      isRefreshing = true;

      try {
        const refreshToken = await tokenStorage.getRefreshToken();
        if (!refreshToken) {
          throw new Error('No refresh token available');
        }

        const refreshResponse = await axios.post(
          `${API_BASE_URL}/api/auth/refresh`,
          { refreshToken },
          { timeout: 15000 }
        );

        const { accessToken, refreshToken: newRefreshToken } =
          refreshResponse.data.data;

        await tokenStorage.saveTokens(accessToken, newRefreshToken);
        notifyRefreshSubscribers(accessToken);

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        }
        return apiClient(originalRequest);
      } catch (refreshError) {
        notifyRefreshSubscribers(null);
        await tokenStorage.clearTokens();
        if (onSessionExpiredCallback) {
          onSessionExpiredCallback();
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiErrorCode(err: unknown): string | undefined {
  if (isAxiosError(err)) {
    const data = err.response?.data as { code?: string } | undefined;
    return data?.code;
  }
  return undefined;
}

export function extractApiErrorEmail(err: unknown): string | undefined {
  if (isAxiosError(err)) {
    const data = err.response?.data as { data?: { email?: string } } | undefined;
    return data?.data?.email;
  }
  return undefined;
}

export function extractApiErrorMessage(err: unknown): string {
  if (isAxiosError(err)) {
    const data = err.response?.data as
      | { message?: string; errors?: { message: string }[] }
      | undefined;

    if (data?.message) return data.message;
    if (data?.errors?.[0]?.message) return data.errors[0].message;

    if (err.code === 'ECONNABORTED') {
      return 'Request timed out. Please verify your network connection and backend server.';
    }
    if (!err.response) {
      return `Cannot reach server at ${API_BASE_URL}. Start the backend, and on a physical device use the same Wi-Fi as the computer running Expo.`;
    }
  }
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred.';
}
