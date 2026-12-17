import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ExpoGoMapLibreWebView } from './ExpoGoMapLibreWebView';
import { NativeMapLibreCanvas } from './NativeMapLibreCanvas';
import {
  MAP_DEFAULTS,
  MAP_MODES,
  isMapLibreNativeAvailable,
  isMapTilerConfigured,
  searchWorldwidePlaces,
} from '@/config/map';
import { BrandColors } from '@/constants/theme';
import {
  MapCameraRequest,
  MapGeocodingResult,
  MapLayerVisibility,
  MapMarkerItem,
  MapMode,
  MapViewportInfo,
} from '@/types/map';

export interface GlobalInteractiveMapProps {
  disasterMarkers: MapMarkerItem[];
  rescuerAndServiceMarkers: MapMarkerItem[];
  shelterMarkers: MapMarkerItem[];
  userCoordinates: [number, number] | null; // [longitude, latitude]
  userLocationLabel?: string;
  loadingLocation?: boolean;
  onRefreshLocation?: () => Promise<void> | void;
  focusMarkerId?: string | null;
  onMarkerAction?: (marker: MapMarkerItem) => void;
  calculateDistanceKm?: (lat: number, lng: number) => number;
  hasFloatingBottomRightButton?: boolean;
}

export function GlobalInteractiveMap({
  disasterMarkers,
  rescuerAndServiceMarkers,
  shelterMarkers,
  userCoordinates,
  userLocationLabel,
  loadingLocation = false,
  onRefreshLocation,
  focusMarkerId,
  onMarkerAction,
  calculateDistanceKm,
  hasFloatingBottomRightButton = false,
}: GlobalInteractiveMapProps) {
  const nativeSupported = useMemo(() => isMapLibreNativeAvailable(), []);
  const maptilerReady = useMemo(() => isMapTilerConfigured(), []);

  const [mapMode, setMapMode] = useState<MapMode>('street');
  const [layers, setLayers] = useState<MapLayerVisibility>({
    disasters: true,
    rescuersAndServices: true,
    shelters: true,
  });
  const [layerSheetVisible, setLayerSheetVisible] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<MapGeocodingResult[]>([]);
  const [searchPin, setSearchPin] = useState<MapMarkerItem | null>(null);

  const [selectedMarker, setSelectedMarker] = useState<MapMarkerItem | null>(null);
  const [cameraRequest, setCameraRequest] = useState<MapCameraRequest | null>(null);
  const [zoomStepRequest, setZoomStepRequest] = useState<{
    delta: number;
    nonce: number;
  } | null>(null);
  const [resetBearingNonce, setResetBearingNonce] = useState(0);
  const [viewport, setViewport] = useState<MapViewportInfo>({
    center: userCoordinates || MAP_DEFAULTS.centerCoordinate,
    zoom: MAP_DEFAULTS.zoom.district,
    bearing: 0,
  });
  const [mapError, setMapError] = useState<string | null>(null);
  const requestNonceRef = useRef(1);

  const allMarkers = useMemo(() => {
    const items: MapMarkerItem[] = [];
    if (layers.disasters) items.push(...disasterMarkers);
    if (layers.rescuersAndServices) items.push(...rescuerAndServiceMarkers);
    if (layers.shelters) items.push(...shelterMarkers);
    if (searchPin) items.push(searchPin);
    return items;
  }, [
    disasterMarkers,
    layers.disasters,
    layers.rescuersAndServices,
    layers.shelters,
    rescuerAndServiceMarkers,
    searchPin,
    shelterMarkers,
  ]);

  const followedUserKey = useRef<string | null>(null);

  const issueCameraFly = (
    coordinates: [number, number],
    zoom?: number,
    bbox?: [number, number, number, number]
  ) => {
    requestNonceRef.current += 1;
    setCameraRequest({
      coordinates,
      zoom,
      bbox,
      nonce: requestNonceRef.current,
    });
  };

  useEffect(() => {
    if (!userCoordinates) return;
    const key = `${userCoordinates[0].toFixed(4)},${userCoordinates[1].toFixed(4)}`;
    if (followedUserKey.current === null) {
      followedUserKey.current = key;
      return;
    }
    if (followedUserKey.current === key) return;
    followedUserKey.current = key;
    issueCameraFly(userCoordinates, MAP_DEFAULTS.zoom.city);
  }, [userCoordinates]);

  // Focus marker when navigated from Alerts or Safe Locations ("Show on Map")
  useEffect(() => {
    if (!focusMarkerId) return;
    const allAvailable = [
      ...disasterMarkers,
      ...rescuerAndServiceMarkers,
      ...shelterMarkers,
    ];
    const target = allAvailable.find((item) => item.id === focusMarkerId);
    if (target) {
      const timer = setTimeout(() => {
        setSelectedMarker(target);
        requestNonceRef.current += 1;
        setCameraRequest({
          coordinates: target.coordinates,
          zoom: 14,
          nonce: requestNonceRef.current,
        });
      }, 150);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [disasterMarkers, focusMarkerId, rescuerAndServiceMarkers, shelterMarkers]);

  // Debounced worldwide geocoding search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const items = await searchWorldwidePlaces(trimmed, userCoordinates);
        if (!cancelled) {
          setSearchResults(items);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchResults([]);
          setSearchError(
            err instanceof Error ? err.message : 'Unable to search places right now.'
          );
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 380);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, userCoordinates]);

  const handleSelectPlace = (place: MapGeocodingResult) => {
    Keyboard.dismiss();
    const newSearchMarker: MapMarkerItem = {
      id: `search-${place.id}`,
      kind: 'search',
      title: place.title,
      subtitle: place.fullName,
      category: 'Search',
      coordinates: place.coordinates,
      isSampleData: false,
    };
    setSearchPin(newSearchMarker);
    setSelectedMarker(newSearchMarker);
    setSearchResults([]);
    setSearchQuery(place.title);

    const isCountry = place.placeTypes.includes('country');
    const isCity =
      place.placeTypes.includes('municipality') ||
      place.placeTypes.includes('county') ||
      place.placeTypes.includes('region');
    const zoom = isCountry ? 5.2 : isCity ? 11.5 : 15.2;
    issueCameraFly(place.coordinates, zoom, place.bbox);
  };

  const handleLocateMe = async () => {
    await onRefreshLocation?.();
    const target = userCoordinates || MAP_DEFAULTS.centerCoordinate;
    issueCameraFly(target, 14.2);
  };

  const handleZoomStep = (delta: number) => {
    requestNonceRef.current += 1;
    setZoomStepRequest({ delta, nonce: requestNonceRef.current });
  };

  const handleResetCompass = () => {
    setResetBearingNonce((n) => n + 1);
  };

  const handleOpenExternalDirections = (marker: MapMarkerItem) => {
    const [lng, lat] = marker.coordinates;
    const url =
      Platform.OS === 'ios'
        ? `http://maps.apple.com/?daddr=${lat},${lng}&q=${encodeURIComponent(marker.title)}`
        : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    Linking.openURL(url).catch(() => undefined);
  };

  const Engine = nativeSupported ? NativeMapLibreCanvas : ExpoGoMapLibreWebView;
  const currentCenter = userCoordinates || MAP_DEFAULTS.centerCoordinate;

  return (
    <View style={styles.root}>
      {/* Interactive Fullscreen Worldwide Map */}
      <Engine
        mapMode={mapMode}
        markers={allMarkers}
        selectedMarkerId={selectedMarker?.id || null}
        userCoordinates={userCoordinates}
        initialCenter={MAP_DEFAULTS.centerCoordinate}
        initialZoom={MAP_DEFAULTS.zoom.country}
        cameraRequest={cameraRequest}
        zoomStepRequest={zoomStepRequest}
        resetBearingNonce={resetBearingNonce}
        onSelectMarker={setSelectedMarker}
        onViewportChange={setViewport}
        onMapError={setMapError}
      />

      {/* Top Overlay: Search + Quick 3 Map Mode Selector + Status Chips */}
      <View style={styles.topOverlay} pointerEvents="box-none">
        {/* Global Geocoding Search Bar */}
        <View style={styles.searchCard}>
          <Ionicons name="search" size={18} color="#475569" />
          <TextInput
            value={searchQuery}
            onChangeText={(text) => {
              setSearchQuery(text);
              if (text.trim().length < 2) {
                setSearchResults([]);
                setSearchError(null);
                setSearching(false);
              }
              if (!text.trim()) {
                setSearchPin(null);
              }
            }}
            placeholder="Search any country, city, or street..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
          {searching ? (
            <ActivityIndicator size="small" color={BrandColors.primaryNavy} />
          ) : searchQuery.length > 0 ? (
            <TouchableOpacity
              onPress={() => {
                setSearchQuery('');
                setSearchResults([]);
                setSearchPin(null);
                setSearchError(null);
              }}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color="#64748B" />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Search Dropdown Results */}
        {searchResults.length > 0 || searchError ? (
          <View style={styles.searchDropdown}>
            {searchError ? (
              <Text style={styles.searchErrorText}>{searchError}</Text>
            ) : (
              <ScrollView
                style={styles.searchResultsScroll}
                keyboardShouldPersistTaps="handled"
              >
                {searchResults.map((place) => (
                  <TouchableOpacity
                    key={place.id}
                    style={styles.searchResultItem}
                    onPress={() => handleSelectPlace(place)}
                  >
                    <Ionicons
                      name="location-outline"
                      size={17}
                      color={BrandColors.primaryNavy}
                    />
                    <View style={styles.searchResultTextCol}>
                      <Text style={styles.searchResultTitle} numberOfLines={1}>
                        {place.title}
                      </Text>
                      <Text style={styles.searchResultSub} numberOfLines={1}>
                        {place.fullName}
                      </Text>
                    </View>
                    {place.placeTypes[0] ? (
                      <View style={styles.placeTypePill}>
                        <Text style={styles.placeTypeText}>{place.placeTypes[0]}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        ) : null}

        {/* Quick Three Map Modes Switcher + Status Chip */}
        <View style={styles.modeAndStatusRow} pointerEvents="box-none">
          <View style={styles.modeSegmented}>
            {MAP_MODES.map((option) => {
              const active = mapMode === option.mode;
              return (
                <TouchableOpacity
                  key={option.mode}
                  style={[styles.modePill, active && styles.modePillActive]}
                  onPress={() => setMapMode(option.mode)}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[styles.modePillText, active && styles.modePillTextActive]}
                  >
                    {option.shortLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.statusChipRow}>
            <View style={styles.engineBadge}>
              <Ionicons
                name={nativeSupported ? 'layers' : 'globe-outline'}
                size={11}
                color="#0B2D48"
              />
              <Text style={styles.engineBadgeText}>
                {nativeSupported ? 'MapLibre Native' : 'MapLibre Web (Expo Go)'}
              </Text>
            </View>
            <View style={styles.sampleNoticeBadge}>
              <Ionicons name="information-circle" size={12} color="#B45309" />
              <Text style={styles.sampleNoticeText}>Sample Alert Markers</Text>
            </View>
          </View>

          {!maptilerReady || mapError ? (
            <View style={styles.warningBanner}>
              <Ionicons name="warning-outline" size={14} color="#991B1B" />
              <Text style={styles.warningText}>
                {mapError || 'MapTiler key missing in mobile/.env; using fallback preview style.'}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Right-Side Professional Map Controls */}
      <View
        style={[
          styles.controlsColumn,
          hasFloatingBottomRightButton && styles.controlsColumnWithSos,
        ]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          style={styles.controlBtn}
          onPress={handleResetCompass}
          accessibilityLabel="Reset map orientation to North"
        >
          <Ionicons
            name="compass-outline"
            size={21}
            color={BrandColors.primaryNavy}
            style={{ transform: [{ rotate: `${-viewport.bearing}deg` }] }}
          />
        </TouchableOpacity>

        <View style={styles.zoomGroup}>
          <TouchableOpacity
            style={[styles.controlBtn, styles.zoomTop]}
            onPress={() => handleZoomStep(1)}
            accessibilityLabel="Zoom in"
          >
            <Ionicons name="add" size={22} color={BrandColors.primaryNavy} />
          </TouchableOpacity>
          <View style={styles.zoomDivider} />
          <TouchableOpacity
            style={[styles.controlBtn, styles.zoomBottom]}
            onPress={() => handleZoomStep(-1)}
            accessibilityLabel="Zoom out"
          >
            <Ionicons name="remove" size={22} color={BrandColors.primaryNavy} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.controlBtn}
          onPress={handleLocateMe}
          accessibilityLabel="Center map on current GPS location"
        >
          {loadingLocation ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : (
            <Ionicons name="locate" size={20} color="#2563EB" />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlBtn, styles.layersBtn]}
          onPress={() => setLayerSheetVisible(true)}
          accessibilityLabel="Open map layers and style selector"
        >
          <Ionicons name="layers-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Bottom Selected Marker Card OR Compact Coordinates/Legend Strip */}
      {selectedMarker ? (
        <View
          style={[
            styles.markerDetailCard,
            hasFloatingBottomRightButton && styles.bottomCardAboveSos,
          ]}
        >
          <View style={styles.markerHeaderRow}>
            <View style={styles.markerTagRow}>
              <View
                style={[
                  styles.markerKindPill,
                  selectedMarker.kind === 'disaster'
                    ? styles.pillDisaster
                    : selectedMarker.kind === 'shelter'
                      ? styles.pillShelter
                      : selectedMarker.kind === 'service'
                        ? styles.pillService
                        : styles.pillSearch,
                ]}
              >
                <Text style={styles.markerKindText}>
                  {selectedMarker.kind === 'disaster'
                    ? selectedMarker.severity
                      ? `${selectedMarker.category || 'Alert'} · ${selectedMarker.severity}`
                      : `${selectedMarker.category || 'Report'} · Not checked`
                    : selectedMarker.kind === 'shelter'
                      ? 'Approved safe place'
                      : selectedMarker.kind === 'service'
                        ? `${selectedMarker.category || 'Emergency'} service`
                        : 'Searched place'}
                </Text>
              </View>
              {selectedMarker.isSampleData ? (
                <Text style={styles.sampleMiniTag}>Sample Data</Text>
              ) : null}
            </View>
            <TouchableOpacity onPress={() => setSelectedMarker(null)} hitSlop={8}>
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <Text style={styles.markerTitle}>{selectedMarker.title}</Text>
          <Text style={styles.markerSubtitle}>
            {selectedMarker.subtitle}
            {calculateDistanceKm
              ? ` • ${calculateDistanceKm(
                selectedMarker.coordinates[1],
                selectedMarker.coordinates[0]
              )} km away`
              : ''}
          </Text>
          {selectedMarker.description ? (
            <Text style={styles.markerDescription} numberOfLines={2}>
              {selectedMarker.description}
            </Text>
          ) : null}

          <View style={styles.markerActionRow}>
            <TouchableOpacity
              style={styles.markerSecondaryBtn}
              onPress={() => handleOpenExternalDirections(selectedMarker)}
            >
              <Ionicons name="navigate-outline" size={15} color={BrandColors.primaryNavy} />
              <Text style={styles.markerSecondaryText}>Directions</Text>
            </TouchableOpacity>
            {onMarkerAction && selectedMarker.kind !== 'search' ? (
              <TouchableOpacity
                style={styles.markerPrimaryBtn}
                onPress={() => onMarkerAction(selectedMarker)}
              >
                <Text style={styles.markerPrimaryText}>
                  {selectedMarker.kind === 'disaster' ? 'View Alert' : 'View Directory'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.bottomMiniStrip} pointerEvents="box-none">
          <TouchableOpacity
            style={styles.gpsMiniPill}
            onPress={() => issueCameraFly(currentCenter, 13.5)}
          >
            <View style={styles.gpsMiniDot} />
            <Text style={styles.gpsMiniText} numberOfLines={1}>
              {userLocationLabel ||
                `${currentCenter[1].toFixed(3)}, ${currentCenter[0].toFixed(3)}`}
              {` • z${viewport.zoom.toFixed(1)}`}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Map Mode & Marker Layer Selector Sheet */}
      <Modal
        visible={layerSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setLayerSheetVisible(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setLayerSheetVisible(false)}>
          <Pressable style={styles.sheetCard} onPress={() => undefined}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Map Modes & Emergency Layers</Text>
              <TouchableOpacity onPress={() => setLayerSheetVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color="#334155" />
              </TouchableOpacity>
            </View>

            <Text style={styles.sheetSectionLabel}>MAP STYLE (MAPTILER)</Text>
            <View style={styles.sheetModeGrid}>
              {MAP_MODES.map((option) => {
                const selected = mapMode === option.mode;
                return (
                  <TouchableOpacity
                    key={option.mode}
                    style={[styles.sheetModeCard, selected && styles.sheetModeCardSelected]}
                    onPress={() => setMapMode(option.mode)}
                  >
                    <Ionicons
                      name={
                        option.mode === 'street'
                          ? 'map-outline'
                          : option.mode === 'satellite'
                            ? 'earth'
                            : 'layers'
                      }
                      size={22}
                      color={selected ? '#FFFFFF' : BrandColors.primaryNavy}
                    />
                    <Text
                      style={[
                        styles.sheetModeTitle,
                        selected && styles.sheetModeTitleSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text
                      style={[styles.sheetModeDesc, selected && styles.sheetModeDescSelected]}
                      numberOfLines={2}
                    >
                      {option.description}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sheetSectionLabel}>DATA LAYERS (SAMPLE PREVIEW)</Text>
            <View style={styles.layerToggleList}>
              <TouchableOpacity
                style={styles.layerToggleRow}
                onPress={() => setLayers((prev) => ({ ...prev, disasters: !prev.disasters }))}
              >
                <View style={styles.layerToggleLeft}>
                  <View style={[styles.layerDot, { backgroundColor: '#DC2626' }]} />
                  <View>
                    <Text style={styles.layerToggleTitle}>Disaster Alert Markers</Text>
                    <Text style={styles.layerToggleSub}>
                      Approved sample floods, landslides, fires & storms ({disasterMarkers.length})
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={layers.disasters ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={layers.disasters ? '#DC2626' : '#94A3B8'}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.layerToggleRow}
                onPress={() =>
                  setLayers((prev) => ({
                    ...prev,
                    rescuersAndServices: !prev.rescuersAndServices,
                  }))
                }
              >
                <View style={styles.layerToggleLeft}>
                  <View style={[styles.layerDot, { backgroundColor: '#0369A1' }]} />
                  <View>
                    <Text style={styles.layerToggleTitle}>
                      Rescuer & Emergency Locations
                    </Text>
                    <Text style={styles.layerToggleSub}>
                      Police, hospitals, fire stations & rescue hubs ({rescuerAndServiceMarkers.length})
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={layers.rescuersAndServices ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={layers.rescuersAndServices ? '#0369A1' : '#94A3B8'}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.layerToggleRow}
                onPress={() => setLayers((prev) => ({ ...prev, shelters: !prev.shelters }))}
              >
                <View style={styles.layerToggleLeft}>
                  <View style={[styles.layerDot, { backgroundColor: '#15803D' }]} />
                  <View>
                    <Text style={styles.layerToggleTitle}>Confirmed Safe Shelters</Text>
                    <Text style={styles.layerToggleSub}>
                      Authority-confirmed assembly zones ({shelterMarkers.length})
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={layers.shelters ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={layers.shelters ? '#15803D' : '#94A3B8'}
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.quickWorldBtn}
              onPress={() => {
                setLayerSheetVisible(false);
                issueCameraFly([20, 20], 2.0);
              }}
            >
              <Ionicons name="globe-outline" size={16} color={BrandColors.primaryNavy} />
              <Text style={styles.quickWorldText}>Zoom Out to Worldwide View</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#E2E8F0',
  },
  topOverlay: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    zIndex: 20,
    gap: 8,
  },
  searchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0B2D48',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 2,
  },
  searchDropdown: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    maxHeight: 220,
    overflow: 'hidden',
    shadowColor: '#0B2D48',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  searchResultsScroll: {
    maxHeight: 220,
  },
  searchErrorText: {
    padding: 12,
    fontSize: 12,
    color: '#B91C1C',
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  searchResultTextCol: {
    flex: 1,
  },
  searchResultTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  searchResultSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  placeTypePill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  placeTypeText: {
    fontSize: 10,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
    textTransform: 'capitalize',
  },
  modeAndStatusRow: {
    gap: 6,
  },
  modeSegmented: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    gap: 3,
    shadowColor: '#0B2D48',
    shadowOpacity: 0.1,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  modePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
  },
  modePillActive: {
    backgroundColor: BrandColors.primaryNavy,
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  modePillTextActive: {
    color: '#FFFFFF',
  },
  statusChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  engineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  engineBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  sampleNoticeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 251, 235, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  sampleNoticeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#92400E',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  warningText: {
    flex: 1,
    fontSize: 11,
    color: '#991B1B',
    fontWeight: '600',
  },
  controlsColumn: {
    position: 'absolute',
    right: 12,
    bottom: 84,
    zIndex: 15,
    alignItems: 'center',
    gap: 10,
  },
  controlsColumnWithSos: {
    bottom: 92,
  },
  controlBtn: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    shadowColor: '#0B2D48',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  zoomGroup: {
    borderRadius: 13,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    shadowColor: '#0B2D48',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  zoomTop: {
    borderWidth: 0,
    borderRadius: 0,
    shadowOpacity: 0,
    elevation: 0,
  },
  zoomBottom: {
    borderWidth: 0,
    borderRadius: 0,
    shadowOpacity: 0,
    elevation: 0,
  },
  zoomDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    width: '100%',
  },
  layersBtn: {
    backgroundColor: BrandColors.primaryNavy,
    borderColor: BrandColors.primaryNavy,
  },
  bottomMiniStrip: {
    position: 'absolute',
    left: 12,
    right: 100,
    bottom: 16,
    zIndex: 15,
  },
  gpsMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    shadowColor: '#0B2D48',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  gpsMiniDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2563EB',
  },
  gpsMiniText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
    maxWidth: 210,
  },
  markerDetailCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 14,
    zIndex: 25,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0B2D48',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    gap: 6,
  },
  bottomCardAboveSos: {
    right: 92,
  },
  markerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  markerTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  markerKindPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pillDisaster: {
    backgroundColor: '#FEE2E2',
  },
  pillShelter: {
    backgroundColor: '#DCFCE7',
  },
  pillService: {
    backgroundColor: '#E0F2FE',
  },
  pillSearch: {
    backgroundColor: '#E2E8F0',
  },
  markerKindText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
  sampleMiniTag: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  markerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
  },
  markerSubtitle: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  markerDescription: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  markerActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  markerSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  markerSecondaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
  markerPrimaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: BrandColors.primaryNavy,
  },
  markerPrimaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 32 : 20,
    gap: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
  },
  sheetSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
  },
  sheetModeGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  sheetModeCard: {
    flex: 1,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    gap: 4,
  },
  sheetModeCardSelected: {
    backgroundColor: BrandColors.primaryNavy,
    borderColor: BrandColors.primaryNavy,
  },
  sheetModeTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: BrandColors.primaryNavy,
    marginTop: 2,
  },
  sheetModeTitleSelected: {
    color: '#FFFFFF',
  },
  sheetModeDesc: {
    fontSize: 10,
    color: '#64748B',
    lineHeight: 13,
  },
  sheetModeDescSelected: {
    color: '#CBD5E1',
  },
  layerToggleList: {
    gap: 8,
  },
  layerToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  layerToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  layerDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  layerToggleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  layerToggleSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  quickWorldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  quickWorldText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
});
