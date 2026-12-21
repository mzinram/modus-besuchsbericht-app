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
