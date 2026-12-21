import type { Account, Contact, PlannedVisit, Questionnaire, RemoteReportSummary } from '../domain/types';

// Fiktive Beispieldaten für Entwicklung und Präsentation (Raum Köln/Düsseldorf).
export const demoAccounts: Account[] = [
  { id: 'a1', name: 'Rheinwerk Maschinenbau GmbH', street: 'Industriestraße 12', postalCode: '50735', city: 'Köln', latitude: 50.9701, longitude: 6.9622, phone: '+49 221 123450', industry: 'Maschinenbau', kind: 'kunde' },
  { id: 'a2', name: 'Domblick Logistik AG', street: 'Hafenstraße 3', postalCode: '50678', city: 'Köln', latitude: 50.9265, longitude: 6.9714, phone: '+49 221 987650', industry: 'Logistik', kind: 'kunde' },
  { id: 'a3', name: 'Ehrenfeld Elektrotechnik KG', street: 'Venloer Straße 210', postalCode: '50823', city: 'Köln', latitude: 50.9496, longitude: 6.9186, phone: '+49 221 555120', industry: 'Elektrotechnik', kind: 'interessent' },
  { id: 'a4', name: 'Deutzer Werkzeugbau GmbH', street: 'Deutz-Mülheimer-Str. 40', postalCode: '51063', city: 'Köln', latitude: 50.9452, longitude: 6.9905, phone: '+49 221 443300', industry: 'Werkzeugbau', kind: 'kunde' },
  { id: 'a5', name: 'Südstadt Medizintechnik GmbH', street: 'Bonner Straße 99', postalCode: '50677', city: 'Köln', latitude: 50.9187, longitude: 6.9601, phone: '+49 221 778899', industry: 'Medizintechnik', kind: 'interessent' },
  { id: 'a6', name: 'Leverkusen Chemiehandel AG', street: 'Kaiser-Wilhelm-Allee 1', postalCode: '51373', city: 'Leverkusen', latitude: 51.0237, longitude: 6.9839, phone: '+49 214 300100', industry: 'Chemie', kind: 'kunde' },
  { id: 'a7', name: 'Bergisch Kunststofftechnik GmbH', street: 'Hauptstraße 75', postalCode: '51465', city: 'Bergisch Gladbach', latitude: 50.9917, longitude: 7.1286, phone: '+49 2202 40400', industry: 'Kunststoff', kind: 'interessent' },
  { id: 'a8', name: 'Rhein-Erft Energie GmbH', street: 'Luxemburger Str. 300', postalCode: '50354', city: 'Hürth', latitude: 50.8771, longitude: 6.8762, phone: '+49 2233 50500', industry: 'Energie', kind: 'kunde' },
  { id: 'a9', name: 'Königsallee Consulting GmbH', street: 'Königsallee 60', postalCode: '40212', city: 'Düsseldorf', latitude: 51.2205, longitude: 6.7801, phone: '+49 211 600600', industry: 'Beratung', kind: 'interessent' },
  { id: 'a10', name: 'Medienhafen Software AG', street: 'Speditionstraße 15', postalCode: '40221', city: 'Düsseldorf', latitude: 51.2131, longitude: 6.7473, phone: '+49 211 300700', industry: 'Software', kind: 'kunde' },
];

const today = new Date();
const at = (h: number, m = 0) => {
  const d = new Date(today);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

export const demoPlannedVisits: PlannedVisit[] = [
  { id: 'v1', accountId: 'a1', start: at(9, 0), subject: 'Jahresgespräch & Rahmenvertrag' },
  { id: 'v2', accountId: 'a4', start: at(11, 30), subject: 'Vorstellung neue Produktlinie' },
  { id: 'v3', accountId: 'a6', start: at(14, 0), subject: 'Reklamation Lieferung KW 50' },
  { id: 'v4', accountId: 'a10', start: at(16, 30), subject: 'Erstgespräch Digitalisierung' },
];

// Fragebögen wie in Modus Master (modus_fragebogen / modus_fragebogenfrage), Stand 21.12.2026.
export const demoQuestionnaires: Questionnaire[] = [
  {
    id: 'fb1',
    name: "Erstgespräch Neukunde",
    description: "Leitfaden für das erste Gespräch mit einem potenziellen Neukunden (Bedarf, Budget, Entscheider, Zeitplan).",
    aiInstruction: "Bewerte die Verkaufschance nach BANT (Budget, Entscheider, Bedarf, Zeitplan) und schlage konkrete nächste Vertriebsschritte vor.",
    questions: [
      { id: 'fb1-1', order: 10, type: 'longtext', text: "Was ist der Anlass für das Gespräch und welche Ziele verfolgt der Kunde?", required: true, helpText: "Geschäftliche Ziele, Auslöser, Erwartungen" },
      { id: 'fb1-2', order: 20, type: 'longtext', text: "Welche Systeme und Lösungen sind aktuell im Einsatz?", helpText: "z. B. CRM, ERP, Excel-Listen, Eigenentwicklungen" },
      { id: 'fb1-3', order: 30, type: 'longtext', text: "Welche Herausforderungen oder Schmerzpunkte wurden genannt?", required: true },
      { id: 'fb1-4', order: 40, type: 'yesno', text: "Ist ein Budget für das Vorhaben vorhanden?", required: true },
      { id: 'fb1-5', order: 50, type: 'longtext', text: "Wer ist an der Entscheidung beteiligt?", helpText: "Namen, Rollen, Einfluss" },
      { id: 'fb1-6', order: 60, type: 'choice', text: "Bis wann soll eine Entscheidung fallen?", options: ["Innerhalb von 3 Monaten", "In 3 bis 6 Monaten", "In 6 bis 12 Monaten", "Noch offen"] },
      { id: 'fb1-7', order: 70, type: 'rating', text: "Wie bewerten Sie das Interesse des Kunden?", helpText: "1 = kein Interesse, 5 = sehr hohes Interesse" },
      { id: 'fb1-8', order: 80, type: 'longtext', text: "Welche nächsten Schritte wurden vereinbart?", required: true },
    ],
  },
  {
    id: 'fb2',
    name: "Jahresgespräch Bestandskunde",
    description: "Jährliches Review mit Bestandskunden: Zufriedenheit, Veränderungen und Potenziale.",
    aiInstruction: "Achte besonders auf Zufriedenheit, Risiken für die Kundenbeziehung und Cross-/Upselling-Potenziale.",
    questions: [
      { id: 'fb2-1', order: 10, type: 'rating', text: "Wie zufrieden ist der Kunde insgesamt mit der Zusammenarbeit?", required: true, helpText: "1 = sehr unzufrieden, 5 = sehr zufrieden" },
      { id: 'fb2-2', order: 20, type: 'longtext', text: "Was läuft gut und was sollte verbessert werden?" },
      { id: 'fb2-3', order: 30, type: 'longtext', text: "Gibt es neue Projekte, Anforderungen oder Veränderungen im Unternehmen?", required: true, helpText: "z. B. Wachstum, Standorte, Umstrukturierung" },
      { id: 'fb2-4', order: 40, type: 'choice', text: "Wo besteht Potenzial für Zusatzleistungen?", options: ["Copilot / KI", "Power Platform", "Support & Wartung", "Schulungen", "Kein Bedarf"] },
      { id: 'fb2-5', order: 50, type: 'yesno', text: "Haben sich Ansprechpartner oder Entscheider geändert?" },
      { id: 'fb2-6', order: 60, type: 'longtext', text: "Welche Vereinbarungen wurden getroffen?", required: true },
    ],
  },
  {
    id: 'fb3',
    name: "Spontantermin",
    description: "Vorlage für spontaner Abstimmung",
    aiInstruction: "Achte bitte auf den Ausblick und Perspektive des Kunden",
    questions: [
      { id: 'fb3-1', order: 10, type: 'longtext', text: "Gib mir eine Zusammenfassung des Kundentermins!", required: true },
      { id: 'fb3-2', order: 20, type: 'choice', text: "Nächste Schritte notwendig?", options: ["Rückruf", "Angebot", "Unterlagen"] },
    ],
  },
  {
    id: 'fb4',
    name: "Messekontakt",
    description: "Kurzer Fragebogen für Gespräche auf Messen und Events.",
    aiInstruction: "Halte die Zusammenfassung kurz und leite eine schnelle Nachfassaktion ab.",
    questions: [
      { id: 'fb4-1', order: 10, type: 'choice', text: "Für welches Thema hat sich der Kontakt interessiert?", options: ["Dynamics 365 Sales", "Customer Service", "Business Central", "Power Platform", "KI / Copilot"], required: true },
      { id: 'fb4-2', order: 20, type: 'choice', text: "Wie groß ist das Unternehmen?", options: ["Unter 50 Mitarbeitende", "50 bis 250 Mitarbeitende", "250 bis 1.000 Mitarbeitende", "Über 1.000 Mitarbeitende"] },
      { id: 'fb4-3', order: 30, type: 'choice', text: "Welche Nachbereitung wünscht der Kontakt?", options: ["Rückruf", "Angebot", "Demo-Termin", "Infomaterial"], required: true },
      { id: 'fb4-4', order: 40, type: 'longtext', text: "Notizen zum Gespräch" },
      { id: 'fb4-5', order: 50, type: 'rating', text: "Wie zufrieden sind Sie mit uns?" },
    ],
  },
];

// Ansprechpartner je Firma (fiktiv)
export const demoContacts: Record<string, Contact[]> = {
  a1: [
    { id: 'c1', name: 'Sabine Krüger', jobTitle: 'Geschäftsführerin', email: 'sabine.krueger@example.com' },
    { id: 'c2', name: 'Thomas Brandt', jobTitle: 'Leiter Einkauf' },
  ],
  a4: [{ id: 'c3', name: 'Martin Schulze', jobTitle: 'Technischer Leiter' }],
  a6: [
    { id: 'c4', name: 'Dr. Anna Becker', jobTitle: 'Vorständin Vertrieb' },
    { id: 'c5', name: 'Jens Hoffmann', jobTitle: 'Qualitätsmanagement' },
  ],
  a10: [{ id: 'c6', name: 'Lena Wagner', jobTitle: 'CIO' }],
};

const daysAgo = (n: number, h = 10) => {
  const d = new Date(today);
  d.setDate(d.getDate() - n);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

// Bereits übertragene Besuchsberichte (fiktiv) für die Berichtsliste
export const demoRemoteReports: (RemoteReportSummary & { notes: string; agreements?: string; nextSteps?: string; reason?: number; contactId?: string; aiSummary?: string })[] = [
  {
    remoteId: 'r1', subject: 'Strategiegespräch Digitalisierung Vertrieb', visitDate: daysAgo(2), accountId: 'a2', accountName: 'Domblick Logistik AG',
    contactName: 'Peter Lange', location: 'Köln', questionnaireId: 'fb1', modifiedOn: daysAgo(2, 15), reason: 2,
    notes: 'Kunde plant die Ablösung der Excel-Tourenplanung. Hohe Priorität für Q2.', agreements: 'Demo-Termin mit IT und Disposition vereinbart.',
    nextSteps: 'Angebot für Workshop bis Freitag.', aiSummary: '## Überblick\n- Ablösung Excel-Tourenplanung\n- Entscheidung im Q2',
  },
  {
    remoteId: 'r2', subject: 'Spontanbesuch Ehrenfeld Elektrotechnik', visitDate: daysAgo(5, 14), accountId: 'a3', accountName: 'Ehrenfeld Elektrotechnik KG',
    location: 'Köln', modifiedOn: daysAgo(5, 16), reason: 4, notes: 'Kurzer Austausch am Empfang, Interesse an Service-Modul.',
  },
  {
    remoteId: 'r3', subject: 'Jahresgespräch Rhein-Erft Energie', visitDate: daysAgo(12, 9), accountId: 'a8', accountName: 'Rhein-Erft Energie GmbH',
    contactName: 'Claudia Schmitz', location: 'Hürth', questionnaireId: 'fb2', modifiedOn: daysAgo(11, 11), reason: 1,
    notes: 'Zufrieden mit dem Support, Wunsch nach Schulung für neue Mitarbeitende.', nextSteps: 'Schulungsangebot senden.',
  },
];
