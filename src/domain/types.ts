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

export interface VisitReport {
  id: string;
  /** Dataverse-ID nach erfolgreicher Synchronisierung */
  remoteId?: string;
  accountId: string;
  accountName: string;
  questionnaireId: string;
  subject: string;
  visitDate: string;
  notes: string;
  /** Gesprächsgrund (Optionswert m365_gesprachsgrund) */
  reason?: number;
  initialAppointment?: boolean;
  nextSteps?: string;
  summary?: string;
  /** Verknüpfter Termin (appointment), falls aus der Tagesplanung gestartet */
  appointmentId?: string;
  answers: Record<string, AnswerValue>;
  photos: Photo[];
  status: ReportStatus;
  syncError?: string;
  checkIn?: { at: string; latitude: number; longitude: number };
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
