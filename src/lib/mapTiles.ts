/**
 * Kartenkacheln: Azure Maps (wenn ein Schlüssel vorliegt), sonst OpenStreetMap.
 *
 * Azure Maps: Render-API "Get Map Tile" (api-version 2024-04-01).
 * Schlüssel: Umgebungsvariable modus_AzureMapsKey in MODUS Master (zur Laufzeit gelesen),
 * ersatzweise VITE_AZURE_MAPS_KEY aus .env.local (wird beim Build eingebettet).
 *   VITE_AZURE_MAPS_GEO  optional "eu" → eu.atlas.microsoft.com (Verarbeitung nur in der EU;
 *                        das Azure-Maps-Konto muss dann in der EU-Geografie angelegt sein)
 *
 * CSP der Umgebung, img-src: https://atlas.microsoft.com bzw. https://eu.atlas.microsoft.com
 * (bei OpenStreetMap: https://tile.openstreetmap.org)
 */
import { appConfig } from '../config/appConfig';

export interface TileLayerDef {
  id: string;
  name: string;
  url: string;
  attribution: string;
  maxZoom: number;
  /** Zusätzliche Ebene darüber, z. B. Straßennamen auf dem Satellitenbild */
  overlayUrl?: string;
  /** Kachelgröße in Pixeln (Azure Maps: 512 → halb so viele Kachelkanten und Abrufe) */
  tileSize: number;
}

/** Schlüssel aus .env.local (nur Fallback, wenn die Umgebungsvariable leer ist) */
export const buildTimeMapKey = import.meta.env.VITE_AZURE_MAPS_KEY?.trim() || undefined;
const host = import.meta.env.VITE_AZURE_MAPS_GEO?.trim().toLowerCase() === 'eu' ? 'eu.atlas.microsoft.com' : 'atlas.microsoft.com';

function azureTile(key: string, tilesetId: string): string {
  const params = new URLSearchParams({
    'api-version': '2024-04-01',
    tilesetId,
    tileSize: '512',
    language: appConfig.speech.language,
    view: 'Auto',
    'subscription-key': key,
  });
  // Leaflet ersetzt {z}/{x}/{y}; diese Platzhalter dürfen nicht URL-kodiert werden
  return `https://${host}/map/tile?${params.toString()}&zoom={z}&x={x}&y={y}`;
}

const azureAttribution = `&copy; ${new Date().getFullYear()} Microsoft, &copy; TomTom`;

export function buildTileLayers(key: string | undefined): TileLayerDef[] {
  if (!key) {
    return [{ id: 'road', name: 'Karte', url: appConfig.map.tileUrl, attribution: appConfig.map.attribution, maxZoom: 19, tileSize: 256 }];
  }
  return [
    { id: 'road', name: 'Karte', url: azureTile(key, 'microsoft.base.road'), attribution: azureAttribution, maxZoom: 22, tileSize: 512 },
    {
      id: 'satellite',
      name: 'Satellit',
      url: azureTile(key, 'microsoft.imagery'),
      overlayUrl: azureTile(key, 'microsoft.base.labels.road'),
      attribution: `${azureAttribution}, &copy; Airbus`,
      maxZoom: 19,
      tileSize: 512,
    },
  ];
}
