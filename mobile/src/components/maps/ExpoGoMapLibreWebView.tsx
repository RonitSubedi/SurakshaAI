import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import WebView, { WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import { getMapStyleUrlForMode } from '@/config/map';
import { BrandColors } from '@/constants/theme';
import { MapEngineProps, MapMarkerItem } from '@/types/map';

const TypedWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView<object>> }
>;

interface WebViewIncomingMessage {
  type: 'ready' | 'tiles' | 'markerPress' | 'mapPress' | 'viewportChange' | 'error';
  id?: string;
  center?: [number, number];
  zoom?: number;
  bearing?: number;
  message?: string;
}

function getMarkerColor(marker: MapMarkerItem): string {
  if (marker.kind === 'search') return '#0B2D48';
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
      return '#C2410C';
  }
}

function getMarkerGlyph(marker: MapMarkerItem): string {
  if (marker.kind === 'search') return 'PIN';
  if (marker.kind === 'shelter') return 'SAFE';
  if (marker.kind === 'service') {
    if (marker.category === 'Hospital') return 'H';
    if (marker.category === 'Fire') return 'F';
    if (marker.category === 'Police') return 'P';
    return 'SOS';
  }
  return '!';
}

function buildMapLibreHtml(
  initialStyleUrl: string,
  initialCenter: [number, number],
  initialZoom: number
): string {
  const safeStyleUrl = JSON.stringify(initialStyleUrl);
  const safeCenter = JSON.stringify(initialCenter);
  const safeZoom = JSON.stringify(initialZoom);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="preconnect" href="https://cdn.jsdelivr.net" />
  <link rel="preconnect" href="https://api.maptiler.com" />
  <link href="https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body, #map {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #e2e8f0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .maplibregl-ctrl-attrib {
      font-size: 9px !important;
      background: rgba(255, 255, 255, 0.72) !important;
      padding: 1px 5px !important;
      border-radius: 4px !important;
    }
    .suraksha-marker {
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 28px;
      height: 28px;
      padding: 0 6px;
      border-radius: 999px;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      border: 2.5px solid #ffffff;
      box-shadow: 0 3px 8px rgba(15, 23, 42, 0.35);
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .suraksha-marker.selected {
      transform: scale(1.26);
      border-color: #fde047;
      box-shadow: 0 0 0 5px rgba(253, 224, 71, 0.38), 0 4px 12px rgba(15, 23, 42, 0.45);
      z-index: 20;
    }
    .user-gps-wrap {
      position: relative;
      width: 26px;
      height: 26px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .user-gps-pulse {
      position: absolute;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: rgba(37, 99, 235, 0.28);
      animation: gpsPulse 2s ease-out infinite;
    }
    .user-gps-dot {
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: #2563eb;
      border: 2.5px solid #ffffff;
      box-shadow: 0 1px 5px rgba(0, 0, 0, 0.4);
      position: relative;
      z-index: 2;
    }
    @keyframes gpsPulse {
      0% { transform: scale(0.75); opacity: 0.9; }
      100% { transform: scale(1.85); opacity: 0; }
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.min.js"></script>
  <script>
    (function () {
      function send(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      if (!window.maplibregl) {
        send({ type: 'error', message: 'MapLibre GL script failed to load. Check internet connection.' });
        return;
      }

      var map = new maplibregl.Map({
        container: 'map',
        style: ${safeStyleUrl},
        center: ${safeCenter},
        zoom: ${safeZoom},
        minZoom: 1.2,
        maxZoom: 19,
        renderWorldCopies: false,
        fadeDuration: 0,
        refreshExpiredTiles: false,
        maxTileCacheSize: 80,
        dragRotate: true,
        pitchWithRotate: false,
        touchZoomRotate: true,
        attributionControl: true
      });

      var activeMarkers = [];
      var userMarker = null;
      var currentStyleUrl = ${safeStyleUrl};

      function clearDataMarkers() {
        for (var i = 0; i < activeMarkers.length; i++) {
          activeMarkers[i].remove();
        }
        activeMarkers = [];
      }

      window.__surakshaSync = function (state) {
        if (!map) return;

        if (state.styleUrl && state.styleUrl !== currentStyleUrl) {
          currentStyleUrl = state.styleUrl;
          map.setStyle(state.styleUrl);
        }

        if (Array.isArray(state.markers)) {
          clearDataMarkers();
          for (var i = 0; i < state.markers.length; i++) {
            (function (item) {
              var el = document.createElement('div');
              el.className = 'suraksha-marker' + (item.selected ? ' selected' : '');
              el.style.backgroundColor = item.color;
              el.textContent = item.glyph;
              el.title = item.title;
              el.addEventListener('click', function (ev) {
                ev.stopPropagation();
                send({ type: 'markerPress', id: item.id });
              });
              var mk = new maplibregl.Marker({ element: el, anchor: 'center' })
                .setLngLat(item.coordinates)
                .addTo(map);
              activeMarkers.push(mk);
            })(state.markers[i]);
          }
        }

        if (Array.isArray(state.userCoordinates) && state.userCoordinates.length === 2) {
          if (!userMarker) {
            var wrap = document.createElement('div');
            wrap.className = 'user-gps-wrap';
            var pulse = document.createElement('div');
            pulse.className = 'user-gps-pulse';
            var dot = document.createElement('div');
            dot.className = 'user-gps-dot';
            wrap.appendChild(pulse);
            wrap.appendChild(dot);
            userMarker = new maplibregl.Marker({ element: wrap, anchor: 'center' })
              .setLngLat(state.userCoordinates)
              .addTo(map);
          } else {
            userMarker.setLngLat(state.userCoordinates);
          }
        }
      };

      window.__surakshaFlyTo = function (req) {
        if (!map || !req) return;
        if (Array.isArray(req.bbox) && req.bbox.length === 4) {
          map.fitBounds(
            [[req.bbox[0], req.bbox[1]], [req.bbox[2], req.bbox[3]]],
            { padding: { top: 100, bottom: 200, left: 40, right: 56 }, duration: 900, maxZoom: 15 }
          );
          return;
        }
        map.flyTo({
          center: req.coordinates,
          zoom: typeof req.zoom === 'number' ? req.zoom : 13,
          duration: 900,
          essential: true
        });
      };

      window.__surakshaZoomDelta = function (delta) {
        if (!map) return;
        var nextZoom = Math.max(1.2, Math.min(19, map.getZoom() + delta));
        map.easeTo({ zoom: nextZoom, duration: 240 });
      };

      window.__surakshaResetBearing = function () {
        if (!map) return;
        map.easeTo({ bearing: 0, pitch: 0, duration: 350 });
      };

      var announcedReady = false;
      function announceReady() {
        if (announcedReady) return;
        announcedReady = true;
        send({ type: 'ready' });
      }
      map.on('style.load', announceReady);
      map.on('idle', function () {
        announceReady();
        send({ type: 'tiles' });
      });

      map.on('click', function () {
        send({ type: 'mapPress' });
      });

      map.on('moveend', function () {
        var c = map.getCenter();
        send({
          type: 'viewportChange',
          center: [c.lng, c.lat],
          zoom: map.getZoom(),
          bearing: map.getBearing()
        });
      });

      map.on('error', function (e) {
        var msg = (e && e.error && e.error.message) ? e.error.message : 'Map tile load warning';
        if (msg.indexOf('401') !== -1 || msg.indexOf('403') !== -1) {
          send({ type: 'error', message: 'MapTiler rejected the API key or style request.' });
        }
      });
    })();
  </script>
</body>
</html>`;
}

export function ExpoGoMapLibreWebView({
  mapMode,
  markers,
  selectedMarkerId,
  userCoordinates,
  initialCenter,
  initialZoom,
  cameraRequest,
  zoomStepRequest,
  resetBearingNonce,
  onSelectMarker,
  onViewportChange,
  onMapError,
}: MapEngineProps) {
  const webViewRef = useRef<WebView<object> | null>(null);
  const [session, setSession] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const [tilesSettled, setTilesSettled] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const htmlSource = useMemo(
    () => buildMapLibreHtml(getMapStyleUrlForMode(mapMode), initialCenter, initialZoom),
    // Rebuild only when the user retries. Style changes are applied with setStyle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session]
  );

  useEffect(() => {
    if (mapReady || loadError) return;
    const timer = setTimeout(() => {
      const message = 'The map did not open. Check your connection, then try again.';
      setLoadError(message);
      onMapError?.(message);
    }, 12000);
    return () => clearTimeout(timer);
  }, [loadError, mapReady, onMapError, session]);

  const styleUrl = useMemo(() => getMapStyleUrlForMode(mapMode), [mapMode]);

  const serializedSyncPayload = useMemo(() => {
    const compactMarkers = markers.map((marker) => ({
      id: marker.id,
      title: marker.title,
      coordinates: marker.coordinates,
      color: getMarkerColor(marker),
      glyph: getMarkerGlyph(marker),
      selected: marker.id === selectedMarkerId,
    }));
    return JSON.stringify({
      styleUrl,
      markers: compactMarkers,
      userCoordinates,
    });
  }, [markers, selectedMarkerId, styleUrl, userCoordinates]);

  useEffect(() => {
    if (!mapReady || !webViewRef.current) return;
    webViewRef.current.injectJavaScript(
      `window.__surakshaSync && window.__surakshaSync(${serializedSyncPayload}); true;`
    );
  }, [mapReady, serializedSyncPayload]);

  useEffect(() => {
    if (!mapReady || !cameraRequest || !webViewRef.current) return;
    const payload = JSON.stringify(cameraRequest);
    webViewRef.current.injectJavaScript(
      `window.__surakshaFlyTo && window.__surakshaFlyTo(${payload}); true;`
    );
  }, [cameraRequest, mapReady]);

  useEffect(() => {
    if (!mapReady || !zoomStepRequest || !webViewRef.current) return;
    webViewRef.current.injectJavaScript(
      `window.__surakshaZoomDelta && window.__surakshaZoomDelta(${zoomStepRequest.delta}); true;`
    );
  }, [mapReady, zoomStepRequest]);

  useEffect(() => {
    if (!mapReady || resetBearingNonce <= 0 || !webViewRef.current) return;
    webViewRef.current.injectJavaScript(
      `window.__surakshaResetBearing && window.__surakshaResetBearing(); true;`
    );
  }, [mapReady, resetBearingNonce]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as WebViewIncomingMessage;
      if (msg.type === 'ready') {
        setMapReady(true);
        setLoadError(null);
        return;
      }
      if (msg.type === 'tiles') {
        setTilesSettled(true);
        return;
      }
      if (msg.type === 'mapPress') {
        onSelectMarker(null);
        return;
      }
      if (msg.type === 'markerPress' && msg.id) {
        const found = markers.find((m) => m.id === msg.id) || null;
        onSelectMarker(found);
        return;
      }
      if (
        msg.type === 'viewportChange' &&
        msg.center &&
        typeof msg.zoom === 'number' &&
        typeof msg.bearing === 'number'
      ) {
        onViewportChange?.({
          center: msg.center,
          zoom: msg.zoom,
          bearing: msg.bearing,
        });
        return;
      }
      if (msg.type === 'error' && msg.message) {
        setLoadError(msg.message);
        onMapError?.(msg.message);
      }
    } catch {
      // Ignore malformed WebView bridge events
    }
  };

  return (
    <View style={styles.container}>
      <TypedWebView
        key={session}
        ref={webViewRef}
        source={{ html: htmlSource }}
        style={styles.webview}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        allowsInlineMediaPlayback
        onMessage={handleMessage}
        onError={() => {
          const message = 'The map could not start. Check your connection, then try again.';
          setLoadError(message);
          onMapError?.(message);
        }}
      />

      {!mapReady && !loadError ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={BrandColors.primaryNavy} />
        </View>
      ) : null}

      {mapReady && !tilesSettled && !loadError ? (
        <View style={styles.tileNote} pointerEvents="none">
          <Text style={styles.tileNoteText}>Loading map details</Text>
        </View>
      ) : null}

      {loadError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity
            onPress={() => {
              setMapReady(false);
              setTilesSettled(false);
              setLoadError(null);
              setSession((value) => value + 1);
            }}
          >
            <Text style={styles.retry}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(248, 250, 252, 0.72)',
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0B2D48',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  tileNote: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tileNoteText: { fontSize: 12, color: '#57534E' },
  errorBox: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 24,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 8,
  },
  errorText: { fontSize: 14, lineHeight: 20, color: '#1C1917' },
  retry: { marginTop: 8, fontSize: 15, fontWeight: '600', color: '#1D4ED8' },
  loadingText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.primaryNavy,
  },
});
