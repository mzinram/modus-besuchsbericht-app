import { useEffect, useMemo } from 'react';
import { MapContainer, Marker, Popup, TileLayer, Circle, LayersControl, LayerGroup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Account, GeoPosition } from '../domain/types';
import { appConfig } from '../config/appConfig';
import { buildTileLayers } from '../lib/mapTiles';
import { useApp } from '../AppState';

const pin = (cls: string, label?: string) =>
  L.divIcon({
    className: 'map-pin-host',
    html: `<div class="map-pin ${cls}"><span>${label ?? ''}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });

/** Leaflet-Optionen je Kachelgröße: 512er-Kacheln eine Zoomstufe tiefer anfordern */
const tileProps = (size: number, maxZoom: number) => ({
  tileSize: size,
  zoomOffset: size === 512 ? -1 : 0,
  minZoom: size === 512 ? 1 : 0,
  maxZoom,
  maxNativeZoom: Math.min(maxZoom, 19),
  className: `tiles-${size}`,
});

const meIcon = L.divIcon({ className: 'map-pin-host', html: '<div class="map-me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });

/**
 * Passt den Ausschnitt nur an, wenn sich fitKey ändert – nicht bei jedem Rendern.
 * So bleibt ein vom Benutzer gewählter Zoom erhalten.
 */
function FitBounds({ points, fitKey }: { points: [number, number][]; fitKey: string }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 13);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);
  return null;
}

/** Größe des Containers ändert sich (Overlay, Drehen, Tastatur): Leaflet neu vermessen */
function Resize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

interface Props {
  /** Alle Firmen, die als Pin erscheinen */
  accounts: Account[];
  /** Firmen, auf die der Ausschnitt anfangs passt (z. B. die im Umkreis); Standard: alle */
  focusIds?: string[];
  /** Firmen, die hervorgehoben werden (z. B. im Umkreis); die übrigen werden blasser gezeichnet */
  highlightIds?: Set<string>;
  position?: GeoPosition;
  radiusKm?: number;
  selectedId?: string;
  onSelect?: (a: Account) => void;
  renderPopup?: (a: Account) => React.ReactNode;
  /** Tour: Firmen in Besuchsreihenfolge – ihre Pins tragen die Nummer */
  tourIds?: string[];
  /** Straßenverlauf der berechneten Route */
  route?: [number, number][][] | null;
}

export function AccountMap({ accounts, focusIds, highlightIds, position, radiusKm, selectedId, onSelect, renderPopup, tourIds, route }: Props) {
  const { mapKey } = useApp();
  const tileLayers = useMemo(() => buildTileLayers(mapKey), [mapKey]);
  const withCoords = useMemo(() => accounts.filter((a) => a.latitude != null && a.longitude != null), [accounts]);
  const touring = !!tourIds;

  const focus = focusIds ? withCoords.filter((a) => focusIds.includes(a.id)) : withCoords;
  const points: [number, number][] = [
    ...focus.map((a) => [a.latitude!, a.longitude!] as [number, number]),
    ...(position ? [[position.latitude, position.longitude] as [number, number]] : []),
  ];
  const fitKey = `${focus.map((a) => a.id).join('|')}#${position ? 'me' : ''}`;

  // Tour-Pins zuletzt zeichnen, damit sie oben liegen
  const ordered = touring ? [...withCoords].sort((a, b) => Number(tourIds.includes(a.id)) - Number(tourIds.includes(b.id))) : withCoords;

  return (
    <MapContainer center={appConfig.map.defaultCenter} zoom={appConfig.map.defaultZoom} className="map" zoomControl={false}>
      {tileLayers.length > 1 ? (
        <LayersControl key={mapKey ? 'azure' : 'osm'} position="bottomleft">
          {tileLayers.map((l, i) => (
            <LayersControl.BaseLayer key={l.id} name={l.name} checked={i === 0}>
              <LayerGroup>
                <TileLayer url={l.url} attribution={l.attribution} {...tileProps(l.tileSize, l.maxZoom)} />
                {l.overlayUrl && <TileLayer url={l.overlayUrl} {...tileProps(l.tileSize, l.maxZoom)} />}
              </LayerGroup>
            </LayersControl.BaseLayer>
          ))}
        </LayersControl>
      ) : (
        <TileLayer key={tileLayers[0].url} url={tileLayers[0].url} attribution={tileLayers[0].attribution} {...tileProps(tileLayers[0].tileSize, tileLayers[0].maxZoom)} />
      )}
      <Resize />
      <FitBounds points={points} fitKey={fitKey} />
      {route && route.length > 0 && (
        <>
          <Polyline positions={route} pathOptions={{ color: '#ffffff', weight: 9, opacity: 0.9 }} interactive={false} />
          <Polyline positions={route} pathOptions={{ color: '#A51164', weight: 5, opacity: 0.95 }} interactive={false} />
        </>
      )}
      {position && (
        <>
          <Marker position={[position.latitude, position.longitude]} icon={meIcon} zIndexOffset={2000} interactive={false} />
          {radiusKm && !touring && (
            <Circle center={[position.latitude, position.longitude]} radius={radiusKm * 1000} pathOptions={{ color: '#00305D', weight: 1, fillOpacity: 0.04 }} interactive={false} />
          )}
        </>
      )}
      {ordered.map((a) => {
        const tourIndex = tourIds?.indexOf(a.id) ?? -1;
        const inTour = tourIndex >= 0;
        const cls = [
          a.kind ?? 'kunde',
          a.id === selectedId && 'selected',
          inTour && 'tour',
          (touring ? !inTour : highlightIds && !highlightIds.has(a.id)) && 'muted',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <Marker
            key={a.id}
            position={[a.latitude!, a.longitude!]}
            icon={pin(cls, inTour ? String(tourIndex + 1) : undefined)}
            title={a.name}
            zIndexOffset={inTour || a.id === selectedId ? 1000 : 0}
            eventHandlers={{ click: () => onSelect?.(a) }}
          >
            {renderPopup && <Popup>{renderPopup(a)}</Popup>}
          </Marker>
        );
      })}
    </MapContainer>
  );
}
