import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Account, GeoPosition } from '../domain/types';
import { appConfig } from '../config/appConfig';

const pin = (cls: string, label?: string) =>
  L.divIcon({
    className: '',
    html: `<div class="map-pin ${cls}">${label ?? ''}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });

const meIcon = L.divIcon({ className: '', html: '<div class="map-me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 13);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
  }, [map, points]);
  return null;
}

interface Props {
  accounts: Account[];
  position?: GeoPosition;
  radiusKm?: number;
  selectedId?: string;
  onSelect?: (a: Account) => void;
  renderPopup?: (a: Account) => React.ReactNode;
  numbered?: boolean;
}

export function AccountMap({ accounts, position, radiusKm, selectedId, onSelect, renderPopup, numbered }: Props) {
  const withCoords = accounts.filter((a) => a.latitude != null && a.longitude != null);
  const points: [number, number][] = [
    ...withCoords.map((a) => [a.latitude!, a.longitude!] as [number, number]),
    ...(position ? [[position.latitude, position.longitude] as [number, number]] : []),
  ];

  return (
    <MapContainer center={appConfig.map.defaultCenter} zoom={appConfig.map.defaultZoom} className="map" zoomControl={false}>
      <TileLayer url={appConfig.map.tileUrl} attribution={appConfig.map.attribution} />
      <FitBounds points={points} />
      {position && (
        <>
          <Marker position={[position.latitude, position.longitude]} icon={meIcon} />
          {radiusKm && <Circle center={[position.latitude, position.longitude]} radius={radiusKm * 1000} pathOptions={{ color: '#0f6cbd', weight: 1, fillOpacity: 0.05 }} />}
        </>
      )}
      {withCoords.map((a, i) => (
        <Marker
          key={a.id}
          position={[a.latitude!, a.longitude!]}
          icon={pin(`${a.kind ?? 'kunde'}${a.id === selectedId ? ' selected' : ''}`, numbered ? String(i + 1) : undefined)}
          eventHandlers={{ click: () => onSelect?.(a) }}
        >
          {renderPopup && <Popup>{renderPopup(a)}</Popup>}
        </Marker>
      ))}
    </MapContainer>
  );
}
