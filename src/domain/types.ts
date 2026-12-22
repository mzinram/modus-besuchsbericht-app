export interface Account {
  id: string;
  name: string;
  street?: string;
  postalCode?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  industry?: string;
  /** Kunde vs. Interessent – für die Darstellung auf der Karte */
  kind?: 'kunde' | 'interessent';
}

export type QuestionType = 'text' | 'longtext' | 'number' | 'yesno' | 'choice' | 'multichoice' | 'rating' | 'date';

export interface Question {
  id: string;
  text: string;
  type: QuestionType;
  options?: string[];
  required?: boolean;
  order: number;
  helpText?: string;
}

export interface Questionnaire {
  id: string;
  name: string;
  description?: string;
  /** KI-Anweisung des Fragebogens – wird dem Copilot-Agent mitgegeben */
  aiInstruction?: string;
  questions: Question[];
}

export type AnswerValue = string | number | boolean | string[] | null;

export interface Photo {
  id: string;
  fileName: string;
  /** data:image/jpeg;base64,... */
  dataUrl: string;
  caption?: string;
  takenAt: string;
  latitude?: number;
  longitude?: number;
  /** bereits als Notiz nach Dataverse übertragen */
  uploaded?: boolean;
}

export type ReportStatus = 'entwurf' | 'bereit' | 'synchronisiert' | 'fehler';

export type VisitMode = 'questionnaire' | 'spontaneous';

export interface Contact {
  id: string;
  name: string;
  jobTitle?: string;
  email?: string;
  phone?: string;
}

/** Eintrag der Berichtsliste aus Dataverse (ohne Antworten) */
export interface RemoteReportSummary {
  remoteId: string;
  subject: string;
  visitDate: string;
  accountId: string;
  accountName: string;
  contactName?: string;
  location?: string;
  questionnaireId?: string;
  /** Gesprächsgrund (Optionswert m365_gesprachsgrund) */
  reason?: number;
  modifiedOn?: string;
}

export interface VisitReport {
  id: string;
  /** Mit Fragebogen oder Spontanbesuch (ohne Fragebogen) */
  mode: VisitMode;
  /** Dataverse-ID nach erfolgreicher Synchronisierung */
  remoteId?: string;
  accountId: string;
  accountName: string;
  questionnaireId: string;
  contactId?: string;
  contactName?: string;
  /** Ort (m365_location) */
  location?: string;
  subject: string;
  visitDate: string;
  notes: string;
  /** Gesprächsgrund (Optionswert m365_gesprachsgrund) */
  reason?: number;
  initialAppointment?: boolean;
  nextSteps?: string;
  /** Vereinbarungen (m365_agreements) */
  agreements?: string;
  summary?: string;
  /** KI-Zusammenfassung aus Dataverse, nur Anzeige */
  aiSummary?: string;
  /** modifiedon in Dataverse beim Laden; schützt vor dem Überschreiben fremder Änderungen */
  remoteModifiedOn?: string;
  /** Verknüpfter Termin (appointment), falls aus der Tagesplanung gestartet */
  appointmentId?: string;
  answers: Record<string, AnswerValue>;
  photos: Photo[];
  status: ReportStatus;
  syncError?: string;
  /** Check-in beim Kunden: Zeit, GPS-Position und Entfernung zur Firmenadresse (Meter) */
  checkIn?: { at: string; latitude: number; longitude: number; accuracy?: number; distanceM?: number };
  /** Check-out: Ende des Besuchs */
  checkOut?: { at: string };
  /** Im Besuch angelegte CRM-Datensätze (Aufgaben, Verkaufschancen, Leads, Kontakte …) */
  createdItems?: CreatedCrmItem[];
  updatedAt: string;
}

export interface PlannedVisit {
  /** ID des Termins (appointment) */
  id: string;
  accountId: string;
  start: string;
  subject: string;
}

export interface GeoPosition {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

/** Aktivität aus der Dynamics-Aktivitätentabelle (activitypointer) */
export interface CrmActivity {
  id: string;
  /** activitytypecode, z. B. task, phonecall, appointment, email */
  type: string;
  typeLabel: string;
  subject: string;
  /** Fälligkeit/Beginn bzw. Erstellung */
  date?: string;
  owner?: string;
  state: 'offen' | 'erledigt' | 'abgebrochen';
  description?: string;
}

/** Gespeicherte Tour (Dataverse-Tabellen modus_tour / modus_tourstopp) */
export type TourStatus = 'geplant' | 'unterwegs' | 'abgeschlossen' | 'abgebrochen';
export type TourStopStatus = 'offen' | 'besucht' | 'übersprungen';

export interface TourStop {
  id?: string;
  /** 1 = erster Stopp */
  order: number;
  accountId?: string;
  name: string;
  address?: string;
  lat?: number;
  lon?: number;
  /** Anfahrt vom vorherigen Punkt */
  legMinutes?: number;
  legKm?: number;
  status: TourStopStatus;
  visitReportId?: string;
}

export interface Tour {
  id?: string;
  name: string;
  /** YYYY-MM-DD */
  date: string;
  status: TourStatus;
  startLabel?: string;
  startLat?: number;
  startLon?: number;
  optimized: boolean;
  distanceKm?: number;
  durationMinutes?: number;
  navigationUrl?: string;
  description?: string;
  stops: TourStop[];
}

export interface TourSummary {
  id: string;
  name: string;
  date: string;
  status: TourStatus;
  stopCount?: number;
  distanceKm?: number;
  durationMinutes?: number;
}

/** Kundenübersicht (360°) für das Overlay im Bericht */
export interface CustomerProfile {
  accountNumber?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  industry?: string;
  customerType?: string;
  category?: string;
  revenue?: string;
  employees?: number;
  owner?: string;
  primaryContact?: string;
  parent?: string;
  description?: string;
}

export interface CrmOpportunity {
  id: string;
  name: string;
  state: 'offen' | 'gewonnen' | 'verloren';
  status?: string;
  value?: number;
  valueLabel?: string;
  closeDate?: string;
  probability?: number;
  stage?: string;
  owner?: string;
}

export interface CrmTicket {
  id: string;
  title: string;
  number?: string;
  state: 'aktiv' | 'gelöst' | 'abgebrochen';
  status?: string;
  priority?: string;
  createdOn?: string;
  owner?: string;
}

export interface CustomerVisit {
  id: string;
  subject: string;
  date?: string;
  contactName?: string;
  reason?: number;
}

export interface CustomerOverview {
  profile: CustomerProfile;
  opportunities: CrmOpportunity[];
  tickets: CrmTicket[];
  visits: CustomerVisit[];
  /** Teilbereiche, die nicht geladen werden konnten (z. B. fehlende Rechte) */
  errors: string[];
}

/** Kopfzeilen einer E-Mail-Aktivität */
export interface EmailHeader {
  from?: string;
  fromAddress?: string;
  to?: string;
  sentAt?: string;
  direction?: 'eingehend' | 'ausgehend';
  attachments?: number;
}

export interface CrmUser {
  id: string;
  name: string;
  title?: string;
  email?: string;
}

export type NewItemKind = 'task' | 'phonecall' | 'appointment' | 'opportunity' | 'lead' | 'contact';

/** Eingaben für einen neuen CRM-Datensatz aus dem Besuch */
export interface NewCrmItem {
  kind: NewItemKind;
  accountId: string;
  accountName: string;
  subject?: string;
  description?: string;
  /** Fälligkeit (Aufgabe, Telefonat) bzw. Beginn (Termin), ISO */
  start?: string;
  /** Ende (Termin), ISO */
  end?: string;
  location?: string;
  /** Zuständig; leer = ich */
  ownerId?: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  jobTitle?: string;
  estimatedValue?: number;
  /** Voraussichtlicher Abschluss (YYYY-MM-DD) */
  closeDate?: string;
}

export interface CreatedCrmItem {
  kind: NewItemKind;
  id: string;
  title: string;
  ownerName?: string;
  date?: string;
  createdAt: string;
}
