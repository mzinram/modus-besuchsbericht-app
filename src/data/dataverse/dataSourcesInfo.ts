import type { getClient } from '@microsoft/power-apps/data';

/**
 * Platzhalter für die Datenquellen-Beschreibung.
 *
 * Nach dem Hinzufügen der Tabellen aus Modus Master:
 *   pa app add data-source --connector dataverse --table account
 *   pa app add data-source --connector dataverse --table <besuchsbericht-tabelle>
 *   ...
 * erzeugt die CLI `.power/schemas/appschemas/dataSourcesInfo.ts`.
 * Dann diese Datei ersetzen durch:
 *   export { dataSourcesInfo } from '../../../.power/schemas/appschemas/dataSourcesInfo';
 */
export const dataSourcesInfo: Parameters<typeof getClient>[0] = {};
