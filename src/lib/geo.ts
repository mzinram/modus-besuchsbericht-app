import type { Account, GeoPosition } from '../domain/types';

const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

/** Luftlinie in km (Haversine) */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function boundingBox(lat: number, lng: number, radiusKm: number) {
  const dLat = radiusKm / 111.32;
  const dLng = radiusKm / (111.32 * Math.cos(rad(lat)));
  return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng };
}

export function formatDistance(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export function getCurrentPosition(): Promise<GeoPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Standort wird von diesem Gerät nicht unterstützt.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'Standortfreigabe wurde verweigert.' : 'Standort konnte nicht ermittelt werden.')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

export function formatAddress(a: Account) {
  return [a.street, [a.postalCode, a.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

export type NavApp = 'system' | 'google' | 'apple' | 'waze' | 'bing';

export const navAppLabels: Record<NavApp, string> = {
  system: 'Standard-Navigation',
  google: 'Google Maps',
  apple: 'Apple Karten',
  waze: 'Waze',
  bing: 'Bing Maps',
};

/**
 * Baut Navigations-Links wie in der Field-Service-App: Ziel per Koordinate
 * (präzise) oder Adresse (Fallback), Übergabe an die Navigations-App des Geräts.
 */
export function navigationUrl(a: Account, app: NavApp): string {
  const hasCoords = a.latitude != null && a.longitude != null;
  const coords = hasCoords ? `${a.latitude},${a.longitude}` : '';
  const dest = encodeURIComponent(hasCoords ? coords : formatAddress(a));
  const label = encodeURIComponent(a.name);
  switch (app) {
    case 'google':
      return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
    case 'apple':
      return `https://maps.apple.com/?daddr=${dest}&dirflg=d&q=${label}`;
    case 'waze':
      return hasCoords ? `https://waze.com/ul?ll=${coords}&navigate=yes` : `https://waze.com/ul?q=${dest}&navigate=yes`;
    case 'bing':
      return `https://www.bing.com/maps?rtp=~${hasCoords ? `pos.${a.latitude}_${a.longitude}_${label}` : `adr.${dest}`}&mode=d`;
    case 'system':
    default: {
      const ua = navigator.userAgent;
      if (/iPhone|iPad|iPod|Macintosh/.test(ua)) return `maps://?daddr=${dest}&dirflg=d`;
      if (/Android/.test(ua)) return hasCoords ? `google.navigation:q=${coords}` : `geo:0,0?q=${dest}`;
      return navigationUrl(a, 'google');
    }
  }
}

export function startNavigation(a: Account, app: NavApp = 'system') {
  window.open(navigationUrl(a, app), '_blank', 'noopener');
}

/**
 * Einfache Routen-Reihenfolge für mehrere Besuche (Nearest-Neighbour ab Startpunkt).
 * Für echte Fahrzeiten kann später Azure Maps Route API angebunden werden.
 */
export function orderByNearestNeighbour<T extends Account>(start: GeoPosition, accounts: T[]): T[] {
  const rest = accounts.filter((a) => a.latitude != null && a.longitude != null);
  const result: T[] = [];
  let cur = { lat: start.latitude, lng: start.longitude };
  while (rest.length) {
    let best = 0;
    let bestD = Infinity;
    rest.forEach((a, i) => {
      const d = distanceKm(cur.lat, cur.lng, a.latitude!, a.longitude!);
      if (d < bestD) { bestD = d; best = i; }
    });
    const [next] = rest.splice(best, 1);
    result.push(next);
    cur = { lat: next.latitude!, lng: next.longitude! };
  }
  return result;
}

/** Google-Maps-Route mit mehreren Zwischenstopps (max. 9 Wegpunkte) */
export function multiStopRouteUrl(stops: Account[]) {
  const pts = stops.filter((a) => a.latitude != null).map((a) => `${a.latitude},${a.longitude}`);
  if (!pts.length) return '';
  const destination = pts[pts.length - 1];
  const waypoints = pts.slice(0, -1).slice(0, 9).join('|');
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}${waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ''}&travelmode=driving`;
}
