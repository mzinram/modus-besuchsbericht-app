import type { Account, PlannedVisit, Questionnaire } from '../domain/types';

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

export const demoQuestionnaires: Questionnaire[] = [
  {
    id: 'q-standard',
    name: 'Standard-Kundenbesuch',
    questions: [
      { id: 'f1', order: 1, type: 'choice', text: 'Art des Besuchs', options: ['Neukundenakquise', 'Bestandskundenpflege', 'Reklamation', 'Projektbesprechung'], required: true },
      { id: 'f2', order: 2, type: 'text', text: 'Gesprächspartner (Name, Funktion)', required: true },
      { id: 'f3', order: 3, type: 'rating', text: 'Kundenzufriedenheit (1–5)' },
      { id: 'f4', order: 4, type: 'multichoice', text: 'Besprochene Themen', options: ['Preise & Konditionen', 'Neue Produkte', 'Service & Wartung', 'Lieferzeiten', 'Wettbewerb', 'Rahmenvertrag'] },
      { id: 'f5', order: 5, type: 'yesno', text: 'Konkreter Bedarf erkannt?' },
      { id: 'f6', order: 6, type: 'number', text: 'Geschätztes Potenzial (EUR)' },
      { id: 'f7', order: 7, type: 'longtext', text: 'Wettbewerbsinformationen' },
      { id: 'f8', order: 8, type: 'date', text: 'Nächster Termin / Wiedervorlage' },
    ],
  },
  {
    id: 'q-messe',
    name: 'Kurzbesuch / Kaltakquise',
    questions: [
      { id: 'k1', order: 1, type: 'text', text: 'Ansprechpartner', required: true },
      { id: 'k2', order: 2, type: 'yesno', text: 'Interesse an einem Folgetermin?', required: true },
      { id: 'k3', order: 3, type: 'choice', text: 'Unternehmensgröße', options: ['< 50 MA', '50–250 MA', '250–1000 MA', '> 1000 MA'] },
      { id: 'k4', order: 4, type: 'longtext', text: 'Notizen zum Bedarf' },
    ],
  },
];
