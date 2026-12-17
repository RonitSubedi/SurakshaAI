import axios from 'axios';
import { Platform, TurboModuleRegistry } from 'react-native';
import { MapGeocodingResult, MapMode, MapModeOption } from '@/types/map';

export type MapTilerStyleId =
  | 'streets-v2'
  | 'outdoor-v2'
  | 'topo-v2'
  | 'dataviz-light'
  | 'satellite'
  | 'hybrid';

export const MAP_MODES: MapModeOption[] = [
  {
    mode: 'street',
    label: 'Standard Street',
    shortLabel: 'Street',
    description: 'Worldwide vector roads, streets, boundaries, and landmarks.',
    styleId: 'streets-v2',
  },
  {
    mode: 'satellite',
    label: 'Satellite Imagery',
    shortLabel: 'Satellite',
    description: 'High-resolution aerial imagery across the globe.',
    styleId: 'satellite',
  },
  {
    mode: 'hybrid',
    label: 'Hybrid Satellite',
    shortLabel: 'Hybrid',
    description: 'Satellite imagery combined with road names, borders, and place labels.',
    styleId: 'hybrid',
  },
];

export const MAPTILER_STYLE_PRESETS: Record<
  MapTilerStyleId,
  { id: MapTilerStyleId; label: string; description: string }
> = {
  'streets-v2': {
    id: 'streets-v2',
    label: 'Streets',
    description: 'Clean road and landmark vector map for emergency navigation.',
  },
  'outdoor-v2': {
    id: 'outdoor-v2',
    label: 'Outdoor & Terrain',
    description: 'Topographic trails and elevation contours for hills and landslides.',
  },
  'topo-v2': {
    id: 'topo-v2',
    label: 'Topographic',
    description: 'Detailed elevation and contour lines for mountainous districts.',
  },
  'dataviz-light': {
    id: 'dataviz-light',
    label: 'Alert Clarity',
    description: 'Minimal light basemap so disaster markers stand out clearly.',
  },
  satellite: {
    id: 'satellite',
    label: 'Satellite',
    description: 'Aerial imagery for assessing floods, landslides, and damaged routes.',
  },
  hybrid: {
    id: 'hybrid',
    label: 'Satellite Hybrid',
    description: 'Aerial imagery overlaid with road names and boundaries.',
  },
};

const PLACEHOLDER_API_KEYS = new Set([
  '',
  'your_maptiler_api_key_here',
  'replace_with_maptiler_api_key',
  'changeme',
]);

function readMapTilerApiKey(): string {
  const raw = (process.env.EXPO_PUBLIC_MAPTILER_API_KEY || '').trim();
  if (!raw || PLACEHOLDER_API_KEYS.has(raw.toLowerCase())) {
    return '';
  }
  return raw;
}

function readDefaultStyleId(): MapTilerStyleId {
  const configured = (process.env.EXPO_PUBLIC_MAPTILER_STYLE_ID || '').trim() as MapTilerStyleId;
  if (configured && configured in MAPTILER_STYLE_PRESETS) {
    return configured;
  }
  return 'streets-v2';
}

export const MAP_DEFAULTS = {
  /** Kathmandu Valley [longitude, latitude] in GeoJSON coordinate order */
  centerCoordinate: [85.324, 27.7172] as [number, number],
  /** Bounding box covering Nepal [SW, NE] */
  nepalBounds: {
    sw: [80.058, 26.347] as [number, number],
    ne: [88.201, 30.447] as [number, number],
  },
  zoom: {
    world: 2.0,
    country: 6.2,
    province: 8.5,
    district: 11.2,
    city: 13.0,
    emergencyFocus: 15.0,
  },
  attributionText: '© MapTiler © OpenStreetMap contributors',
  fallbackOpenStyleUrl: 'https://demotiles.maplibre.org/style.json',
} as const;

export function isMapTilerConfigured(): boolean {
  return readMapTilerApiKey().length > 0;
}

export function getDefaultMapTilerStyleId(): MapTilerStyleId {
  return readDefaultStyleId();
}

export function getStyleIdForMode(mode: MapMode): MapTilerStyleId {
  const match = MAP_MODES.find((item) => item.mode === mode);
  return match ? match.styleId : 'streets-v2';
}

/**
 * Builds the MapTiler style.json URL from EXPO_PUBLIC_MAPTILER_API_KEY.
 * Returns null if the API key is missing or still set to a placeholder.
 */
export function getMapTilerStyleUrl(
  styleId: MapTilerStyleId = readDefaultStyleId()
): string | null {
  const apiKey = readMapTilerApiKey();
  if (!apiKey) {
    return null;
  }
  const encodedKey = encodeURIComponent(apiKey);
  return `https://api.maptiler.com/maps/${styleId}/style.json?key=${encodedKey}`;
}

export function getMapStyleUrlForMode(mode: MapMode): string {
  const styleId = getStyleIdForMode(mode);
  return getMapTilerStyleUrl(styleId) || MAP_DEFAULTS.fallbackOpenStyleUrl;
}

/**
 * Returns the configured MapTiler style URL when available, or falls back to
 * MapLibre's unkeyed public demo style if no key is present.
 */
export function getResolvedMapStyleUrl(
  styleId: MapTilerStyleId = readDefaultStyleId()
): string {
  return getMapTilerStyleUrl(styleId) || MAP_DEFAULTS.fallbackOpenStyleUrl;
}

/**
 * Global search for countries, cities, and streets via MapTiler Geocoding API.
 */
export async function searchWorldwidePlaces(
  query: string,
  proximity?: [number, number] | null
): Promise<MapGeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return [];
  }

  const apiKey = readMapTilerApiKey();
  if (!apiKey) {
    throw new Error('MapTiler API key is not configured in environment variables.');
  }

  const params: Record<string, string | number | boolean> = {
    key: apiKey,
    limit: 6,
    fuzzyMatch: true,
    language: 'en',
  };
  if (proximity) {
    params.proximity = `${proximity[0]},${proximity[1]}`;
  }

  const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(trimmed)}.json`;
  const response = await axios.get<{
    features?: {
      id?: string;
      text?: string;
      place_name?: string;
      place_type?: string[];
      center?: [number, number];
      bbox?: [number, number, number, number];
      geometry?: { coordinates?: [number, number] };
    }[];
  }>(url, { params, timeout: 8000 });

  const features = response.data?.features || [];
  return features
    .map((feat, idx) => {
      const coords = feat.center || feat.geometry?.coordinates;
      if (!coords || coords.length < 2) {
        return null;
      }
      const item: MapGeocodingResult = {
        id: feat.id || `geo-${idx}-${coords[0]}`,
        title: feat.text || feat.place_name || trimmed,
        fullName: feat.place_name || feat.text || trimmed,
        placeTypes: feat.place_type || [],
        coordinates: [coords[0], coords[1]],
        bbox:
          feat.bbox && feat.bbox.length === 4
            ? [feat.bbox[0], feat.bbox[1], feat.bbox[2], feat.bbox[3]]
            : undefined,
      };
      return item;
    })
    .filter((item): item is MapGeocodingResult => item !== null);
}

/**
 * Checks safely without throwing whether the MapLibre React Native native module
 * is compiled into the current runtime (false in Expo Go, true in dev/release builds).
 */
export function isMapLibreNativeAvailable(): boolean {
  if (Platform.OS === 'web') {
    return false;
  }
  try {
    return TurboModuleRegistry.get('MLRNMapViewModule') != null;
  } catch {
    return false;
  }
}

/**
 * Returns non-sensitive readiness info for diagnostics without exposing the full key.
 */
export function getMapIntegrationStatus(): {
  mapTilerConfigured: boolean;
  maskedKey: string | null;
  defaultStyleId: MapTilerStyleId;
  nativeModuleAvailable: boolean;
  runtimeMode: 'native_build' | 'expo_go_or_web';
} {
  const apiKey = readMapTilerApiKey();
  const maskedKey =
    apiKey.length >= 8
      ? `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}`
      : apiKey.length > 0
        ? '****'
        : null;
  const nativeModuleAvailable = isMapLibreNativeAvailable();

  return {
    mapTilerConfigured: apiKey.length > 0,
    maskedKey,
    defaultStyleId: readDefaultStyleId(),
    nativeModuleAvailable,
    runtimeMode: nativeModuleAvailable ? 'native_build' : 'expo_go_or_web',
  };
}
