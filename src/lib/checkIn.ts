import type { Account, GeoPosition, VisitReport } from '../domain/types';
import { distanceKm } from './geo';

export type CheckIn = NonNullable<VisitReport['checkIn']>;

/** Bis zu dieser Entfernung (Meter) zur Firmenadresse gilt der Check-in als „vor Ort“ */
export const ON_SITE_M = 500;

/** Check-in aus einer Position; Entfernung zur Firma, falls deren Koordinaten bekannt sind */
export function makeCheckIn(p: GeoPosition, account?: Account): CheckIn {
  const d =
    account?.latitude != null && account.longitude != null
      ? distanceKm(p.latitude, p.longitude, account.latitude, account.longitude) * 1000
      : undefined;
  return {
    at: new Date().toISOString(),
    latitude: p.latitude,
    longitude: p.longitude,
    accuracy: p.accuracy,
    distanceM: d != null ? Math.round(d) : undefined,
  };
}

export const clock = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export function duration(fromIso: string, toIso: string): string {
  const m = Math.max(0, Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000));
  return m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std. ${String(m % 60).padStart(2, '0')} Min.`;
}

export const formatMeters = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
