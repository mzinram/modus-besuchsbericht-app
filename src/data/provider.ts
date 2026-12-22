import type { Account, Contact, CreatedCrmItem, CrmActivity, CrmUser, NewCrmItem, PlannedVisit, Questionnaire, RemoteReportSummary, VisitReport, EmailHeader, CustomerOverview, Tour, TourSummary } from '../domain/types';

export interface SubmitResult {
  remoteId: string;
  modifiedOn?: string;
}

export interface ReportPage {
  items: RemoteReportSummary[];
  /** Fortsetzung für die nächste Seite */
  next?: string;
}

/**
 * Abstraktion der Datenquelle. Die UI kennt nur dieses Interface –
 * ob dahinter Demo-Daten oder Dataverse (Modus Master) stehen, ist austauschbar.
 */
export interface DataProvider {
  readonly mode: 'demo' | 'dataverse';
  getAccounts(): Promise<Account[]>;
  /** Firmen in einem Umkreis (Bounding Box) – Grundlage für "Firmen in der Nähe" */
  getAccountsInArea(lat: number, lng: number, radiusKm: number): Promise<Account[]>;
  /** Termine mit Firmenbezug; ohne Zeitraum: heute und die nächsten 14 Tage */
  getPlannedVisits(range?: { from: Date; to: Date }): Promise<PlannedVisit[]>;
  getQuestionnaires(): Promise<Questionnaire[]>;
  /** Ansprechpartner einer Firma */
  getContacts(accountId: string): Promise<Contact[]>;
  /** Besuchsberichte aus Dataverse, neueste zuerst, seitenweise */
  listReports(search: string, next?: string): Promise<ReportPage>;
  /** Vollständiger Bericht inkl. Antworten, als lokaler Entwurf zum Bearbeiten */
  loadReport(remoteId: string, questionnaires: Questionnaire[]): Promise<VisitReport>;
  /** Überträgt einen Bericht inkl. Antworten und Fotos. Gibt die Remote-ID zurück. */
  /** Schreibt den Bericht samt Antworten und Fotos; liefert ID und neuen Änderungsstempel */
  submitReport(report: VisitReport): Promise<SubmitResult>;
  /** Aktivitäten zu einer Firma (Bezug), neueste zuerst */
  getActivities(accountId: string): Promise<CrmActivity[]>;
  /** Aktive Benutzer suchen (für „Zuständig“) */
  searchUsers(query: string): Promise<CrmUser[]>;
  /** Absender, Empfänger, Versandzeit einer E-Mail */
  getEmailHeader(emailId: string): Promise<EmailHeader>;
  /** Legt Aufgabe, Telefonat, Termin, Verkaufschance, Lead oder Kontakt an */
  createCrmItem(item: NewCrmItem): Promise<CreatedCrmItem>;
  /** Kundenübersicht: Stammdaten, Verkaufschancen, Tickets, letzte Besuche */
  getCustomerOverview(accountId: string): Promise<CustomerOverview>;
  /** Gespeicherte Touren (neueste Tourtage zuerst) */
  listTours(range?: { from: string; to: string }): Promise<TourSummary[]>;
  loadTour(id: string): Promise<Tour>;
  /** Anlegen oder aktualisieren; liefert die ID */
  saveTour(tour: Tour): Promise<string>;
  deleteTour(id: string): Promise<void>;
  /** SharePoint-Ablage der Firma (wie das iFrame im CRM-Formular) */
  getSharePointUrl(accountId: string): Promise<string>;
  /** Wert einer Umgebungsvariablen (Power Platform), z. B. den Azure-Maps-Schlüssel */
  getEnvironmentVariable(schemaName: string): Promise<string | undefined>;
}
