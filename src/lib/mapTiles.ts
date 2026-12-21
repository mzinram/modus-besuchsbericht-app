/**
 * Kartenkacheln: Azure Maps (wenn ein Schlüssel gesetzt ist), sonst OpenStreetMap.
 *
 * Azure Maps: Render-API "Get Map Tile" (api-version 2024-04-01).
 *   VITE_AZURE_MAPS_KEY  Schlüssel des Azure-Maps-Kontos (in .env.local, wird beim Build eingebettet)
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
}

const key = import.meta.env.VITE_AZURE_MAPS_KEY?.trim();
const host = import.meta.env.VITE_AZURE_MAPS_GEO?.trim().toLowerCase() === 'eu' ? 'eu.atlas.microsoft.com' : 'atlas.microsoft.com';

export const mapProvider: 'azure' | 'osm' = key ? 'azure' : 'osm';

/** Host, der in der CSP (img-src) freigegeben sein muss */
export const tileHost = key ? `https://${host}` : 'https://tile.openstreetmap.org';

function azureTile(tilesetId: string): string {
  const params = new URLSearchParams({
    'api-version': '2024-04-01',
    tilesetId,
    tileSize: '256',
    language: appConfig.speech.language,
    view: 'Auto',
    'subscription-key': key ?? '',
  });
  // Leaflet ersetzt {z}/{x}/{y}; diese Platzhalter dürfen nicht URL-kodiert werden
  return `https://${host}/map/tile?${params.toString()}&zoom={z}&x={x}&y={y}`;
}

const azureAttribution = `&copy; ${new Date().getFullYear()} Microsoft, &copy; TomTom`;

export const tileLayers: TileLayerDef[] = key
  ? [
      { id: 'road', name: 'Karte', url: azureTile('microsoft.base.road'), attribution: azureAttribution, maxZoom: 22 },
      {
        id: 'satellite',
        name: 'Satellit',
        url: azureTile('microsoft.imagery'),
        overlayUrl: azureTile('microsoft.base.labels.road'),
        attribution: `${azureAttribution}, &copy; Airbus`,
        maxZoom: 19,
      },
    ]
  : [{ id: 'road', name: 'Karte', url: appConfig.map.tileUrl, attribution: appConfig.map.attribution, maxZoom: 19 }];
