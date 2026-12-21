import type { Account, PlannedVisit, Questionnaire, VisitReport } from '../domain/types';

/**
 * Abstraktion der Datenquelle. Die UI kennt nur dieses Interface –
 * ob dahinter Demo-Daten oder Dataverse (Modus Master) stehen, ist austauschbar.
 */
export interface DataProvider {
  readonly mode: 'demo' | 'dataverse';
  getAccounts(): Promise<Account[]>;
  /** Firmen in einem Umkreis (Bounding Box) – Grundlage für "Firmen in der Nähe" */
  getAccountsInArea(lat: number, lng: number, radiusKm: number): Promise<Account[]>;
  getPlannedVisits(): Promise<PlannedVisit[]>;
  getQuestionnaires(): Promise<Questionnaire[]>;
  /** Überträgt einen Bericht inkl. Antworten und Fotos. Gibt die Remote-ID zurück. */
  submitReport(report: VisitReport): Promise<string>;
  /** Wert einer Umgebungsvariablen (Power Platform), z. B. den Azure-Maps-Schlüssel */
  getEnvironmentVariable(schemaName: string): Promise<string | undefined>;
}
