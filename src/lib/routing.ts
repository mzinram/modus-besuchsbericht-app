/**
 * Fahrtrouten über Azure Maps „Route Directions“ (api-version 2025-01-01), nach dem Vorbild der
 * MODUS Service App. Der Schlüssel ist derselbe wie für die Kartenkacheln (modus_AzureMapsKey).
 * CSP der Umgebung, connect-src: https://atlas.microsoft.com (bzw. eu.atlas.microsoft.com).
 */
export interface Stop {
  lat: number;
  lon: number;
}

export interface DriveRoute {
  /** Straßenverlauf als [lat, lon]-Linien */
  path: [number, number][][];
  /** Meter */
  distance: number;
  /** Sekunden inkl. aktuellem Verkehr */
  duration: number;
  legs: { distance: number; duration: number }[];
  /** Besuchsreihenfolge als Indizes in die gesendeten Stopps */
  order: number[];
}

const host = import.meta.env.VITE_AZURE_MAPS_GEO?.trim().toLowerCase() === 'eu' ? 'eu.atlas.microsoft.com' : 'atlas.microsoft.com';

export const ROUTE_UNAVAILABLE =
  'Die Fahrstrecke kann gerade nicht berechnet werden (offline oder Azure Maps nicht freigegeben). Die Navigation funktioniert trotzdem.';

/** Berechnet eine Autoroute durch die Stopps; mit optimize darf Azure Maps die Zwischenstopps umsortieren. */
export async function drive(key: string, stops: Stop[], optimize = false, signal?: AbortSignal): Promise<DriveRoute> {
  if (stops.length < 2) throw new Error('Für eine Route werden mindestens zwei Punkte benötigt.');
  const body = {
    type: 'FeatureCollection',
    features: stops.map((s, i) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
      properties: { pointIndex: i, pointType: 'waypoint' },
    })),
    travelMode: 'driving',
    optimizeRoute: 'fastestWithTraffic',
    routeOutputOptions: ['routePath'],
    ...(optimize && stops.length > 3 ? { optimizeWaypointOrder: true } : {}),
  };
  let res: Response;
  try {
    res = await fetch(`https://${host}/route/directions?api-version=2025-01-01&subscription-key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/geo+json', 'Accept-Language': 'de-DE' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error(ROUTE_UNAVAILABLE);
  }
  if (!res.ok) {
    const detail = (await res.json().catch(() => undefined)) as { error?: { message?: string } } | undefined;
    throw new Error(
      res.status === 400
        ? `Für diese Punkte wurde keine Straßenroute gefunden.${detail?.error?.message ? ` (${detail.error.message})` : ''}`
        : `Azure Maps hat die Route abgelehnt (HTTP ${res.status}).`,
    );
  }
  const data = (await res.json()) as {
    features?: {
      geometry: { type: string; coordinates: number[][][] };
      properties: {
        distanceInMeters?: number;
        durationInSeconds?: number;
        durationTrafficInSeconds?: number;
        legs?: { distanceInMeters: number; durationInSeconds: number }[];
        optimizedWaypoints?: { inputIndex: number; optimizedIndex: number }[];
      };
    }[];
  };
  const line = data.features?.find((f) => f.geometry.type === 'MultiLineString');
  if (!line) throw new Error('Azure Maps hat keine Route geliefert.');
  const p = line.properties;
  const order = stops.map((_, i) => i);
  // optimizedWaypoints beschreibt die Zwischenstopps; die Indizes zählen ab dem ersten Stopp
  for (const w of p.optimizedWaypoints ?? []) order[w.optimizedIndex] = w.inputIndex;
  return {
    path: line.geometry.coordinates.map((part) => part.map(([lon, lat]) => [lat, lon] as [number, number])),
    distance: p.distanceInMeters ?? 0,
    duration: p.durationTrafficInSeconds ?? p.durationInSeconds ?? 0,
    legs: (p.legs ?? []).map((l) => ({ distance: l.distanceInMeters, duration: l.durationInSeconds })),
    order,
  };
}

/** Navigation in Google Maps: Start, bis zu 9 Zwischenstopps, Ziel */
export function tourNavigationUrl(stops: Stop[]): string {
  const t = (s: Stop) => `${s.lat.toFixed(6)},${s.lon.toFixed(6)}`;
  const params = new URLSearchParams({ api: '1', destination: t(stops[stops.length - 1]), travelmode: 'driving' });
  if (stops.length > 1) params.set('origin', t(stops[0]));
  const between = stops.slice(1, -1).slice(0, 9);
  if (between.length) params.set('waypoints', between.map(t).join('|'));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function driveTime(seconds: number): string {
  const m = Math.max(1, Math.round(seconds / 60));
  return m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std. ${String(m % 60).padStart(2, '0')} Min.`;
}

export const formatKm = (meters: number) => (meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`);
