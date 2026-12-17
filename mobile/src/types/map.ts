import { AlertSeverity, DisasterCategory } from './dashboard';

export type MapMode = 'street' | 'satellite' | 'hybrid';

export interface MapModeOption {
  mode: MapMode;
  label: string;
  shortLabel: string;
  description: string;
  styleId: 'streets-v2' | 'satellite' | 'hybrid';
}

export interface MapLayerVisibility {
  disasters: boolean;
  rescuersAndServices: boolean;
  shelters: boolean;
}

export type MapMarkerKind = 'disaster' | 'service' | 'shelter' | 'search';

export interface MapMarkerItem {
  id: string;
  kind: MapMarkerKind;
  title: string;
  subtitle: string;
  description?: string;
  coordinates: [number, number]; // [longitude, latitude]
  severity?: AlertSeverity;
  category?: DisasterCategory | 'Police' | 'Hospital' | 'Fire' | 'Rescue Hub' | 'Shelter' | 'Search';
  radiusKm?: number;
  issuedAt?: string;
  approvedBy?: string;
  facilities?: string[];
  capacity?: number;
  isSampleData: boolean;
}

export interface MapGeocodingResult {
  id: string;
  title: string;
  fullName: string;
  placeTypes: string[];
  coordinates: [number, number]; // [longitude, latitude]
  bbox?: [number, number, number, number]; // [west, south, east, north]
}

export interface MapCameraRequest {
  coordinates: [number, number]; // [longitude, latitude]
  zoom?: number;
  bbox?: [number, number, number, number];
  nonce: number;
}

export interface MapViewportInfo {
  center: [number, number];
  zoom: number;
  bearing: number;
}

export interface MapEngineProps {
  mapMode: MapMode;
  markers: MapMarkerItem[];
  selectedMarkerId: string | null;
  userCoordinates: [number, number] | null; // [longitude, latitude]
  initialCenter: [number, number];
  initialZoom: number;
  cameraRequest: MapCameraRequest | null;
  zoomStepRequest: { delta: number; nonce: number } | null;
  resetBearingNonce: number;
  onSelectMarker: (marker: MapMarkerItem | null) => void;
  onViewportChange?: (viewport: MapViewportInfo) => void;
  onMapError?: (message: string) => void;
}
