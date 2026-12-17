import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type {
  CameraRef,
  MapProps,
  MapRef,
  ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import { getMapStyleUrlForMode, isMapLibreNativeAvailable } from '@/config/map';
import { BrandColors } from '@/constants/theme';
import { MapEngineProps, MapMarkerItem } from '@/types/map';

type MapLibreModuleShape = typeof import('@maplibre/maplibre-react-native');

function getMarkerColor(marker: MapMarkerItem): string {
  if (marker.kind === 'search') return BrandColors.primaryNavy;
  if (marker.kind === 'shelter') return '#15803D';
  if (marker.kind === 'service') return '#0369A1';
  switch (marker.severity) {
    case 'Critical':
      return '#B91C1C';
    case 'High':
      return '#DC2626';
    case 'Medium':
      return '#EA580C';
    default:
      return '#CA8A04';
  }
}

function getMarkerIcon(marker: MapMarkerItem): keyof typeof Ionicons.glyphMap {
  if (marker.kind === 'search') return 'location';
  if (marker.kind === 'shelter') return 'home';
  if (marker.kind === 'service') {
    if (marker.category === 'Hospital') return 'medkit';
    if (marker.category === 'Fire') return 'flame';
    if (marker.category === 'Police') return 'shield-checkmark';
    return 'compass';
  }
  return 'warning';
}

export function NativeMapLibreCanvas({
  mapMode,
  markers,
  selectedMarkerId,
  initialCenter,
  initialZoom,
  cameraRequest,
  zoomStepRequest,
  resetBearingNonce,
  onSelectMarker,
  onViewportChange,
  onMapError,
}: MapEngineProps) {
  const mapRef = useRef<MapRef | null>(null);
  const cameraRef = useRef<CameraRef | null>(null);
  const zoomRef = useRef<number>(initialZoom);

  const mapLibreModule = useMemo<MapLibreModuleShape | null>(() => {
    if (!isMapLibreNativeAvailable()) {
      return null;
    }
    try {
      // Lazy-require only after verifying MLRNMapViewModule exists in native runtime.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('@maplibre/maplibre-react-native') as MapLibreModuleShape;
    } catch {
      return null;
    }
  }, []);

  const styleUrl = useMemo(() => getMapStyleUrlForMode(mapMode), [mapMode]);

  useEffect(() => {
    if (!cameraRequest || !cameraRef.current) return;
    if (cameraRequest.bbox) {
      cameraRef.current.fitBounds(cameraRequest.bbox, {
        padding: { top: 96, right: 48, bottom: 200, left: 48 },
        duration: 850,
        easing: 'fly',
      });
      return;
    }
    const targetZoom = cameraRequest.zoom ?? 12.5;
    zoomRef.current = targetZoom;
    cameraRef.current.flyTo({
      center: cameraRequest.coordinates,
      zoom: targetZoom,
      duration: 850,
      easing: 'fly',
    });
  }, [cameraRequest]);

  useEffect(() => {
    if (!zoomStepRequest || !cameraRef.current) return;
    const nextZoom = Math.max(1.5, Math.min(19, zoomRef.current + zoomStepRequest.delta));
    zoomRef.current = nextZoom;
    cameraRef.current.zoomTo(nextZoom, { duration: 250 });
  }, [zoomStepRequest]);

  useEffect(() => {
    if (resetBearingNonce <= 0 || !cameraRef.current) return;
    void cameraRef.current.setStop({
      bearing: 0,
      pitch: 0,
      duration: 350,
      easing: 'ease',
    });
  }, [resetBearingNonce]);

  if (!mapLibreModule) {
    return (
      <View style={styles.unavailableBox}>
        <Ionicons name="map-outline" size={32} color={BrandColors.primaryNavy} />
        <Text style={styles.unavailableTitle}>Native MapLibre Unavailable</Text>
        <Text style={styles.unavailableText}>
          This binary does not include compiled MapLibre native code.
        </Text>
      </View>
    );
  }

  const { Map, Camera, UserLocation, Marker } = mapLibreModule;

  const handleRegionChange: MapProps['onRegionDidChange'] = (event) => {
    const nativeEvent = event.nativeEvent as ViewStateChangeEvent;
    if (!nativeEvent) return;
    zoomRef.current = nativeEvent.zoom;
    onViewportChange?.({
      center: nativeEvent.center,
      zoom: nativeEvent.zoom,
      bearing: nativeEvent.bearing,
    });
  };

  return (
    <Map
      ref={mapRef}
      style={styles.map}
      mapStyle={styleUrl}
      compass={false}
      logo={false}
      attribution={false}
      dragPan
      touchZoom
      touchRotate
      touchPitch
      onPress={() => onSelectMarker(null)}
      onRegionDidChange={handleRegionChange}
      onDidFailLoadingMap={() =>
        onMapError?.('Unable to load MapTiler map tiles. Check internet connectivity and API key.')
      }
    >
      <Camera
        ref={cameraRef}
        initialViewState={{
          center: initialCenter,
          zoom: initialZoom,
          bearing: 0,
          pitch: 0,
        }}
        minZoom={1.2}
        maxZoom={19}
      />

      <UserLocation animated />

      {markers.map((marker) => {
        const selected = marker.id === selectedMarkerId;
        const bg = getMarkerColor(marker);
        return (
          <Marker key={marker.id} id={marker.id} lngLat={marker.coordinates} anchor="center">
            <TouchableOpacity
              onPress={() => onSelectMarker(marker)}
              activeOpacity={0.85}
              style={[styles.pinBase, { backgroundColor: bg }, selected && styles.pinSelected]}
            >
              <Ionicons name={getMarkerIcon(marker)} size={selected ? 17 : 14} color="#FFFFFF" />
            </TouchableOpacity>
          </Marker>
        );
      })}
    </Map>
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
  },
  pinBase: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  pinSelected: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3,
    borderColor: '#FDE047',
  },
  unavailableBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
  },
  unavailableTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  unavailableText: {
    marginTop: 6,
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
  },
});
