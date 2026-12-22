import type { Tour } from '../domain/types';
import type { DataProvider } from './provider';
import { demoAccounts, demoContacts, demoPlannedVisits, demoQuestionnaires, demoRemoteReports } from './demoData';
import { distanceKm } from '../lib/geo';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

const demoUsers = [
  { id: 'u1', name: 'Anna Innendienst', title: 'Vertriebsinnendienst', email: 'anna@example.com' },
  { id: 'u2', name: 'Ben Technik', title: 'Presales', email: 'ben@example.com' },
  { id: 'u3', name: 'Clara Service', title: 'Kundenservice', email: 'clara@example.com' },
];
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();

/** Demo-Touren im Speicher */
const demoTours = new Map<string, Tour>();

export const demoProvider: DataProvider = {
  mode: 'demo',
  async listTours(range) {
    await delay();
    return [...demoTours.values()]
      .filter((t) => !range || (t.date >= range.from && t.date <= range.to))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((t) => ({ id: t.id!, name: t.name, date: t.date, status: t.status, stopCount: t.stops.length, distanceKm: t.distanceKm, durationMinutes: t.durationMinutes }));
  },
  async loadTour(id) {
    await delay();
    const t = demoTours.get(id);
    if (!t) throw new Error('Tour nicht gefunden');
    return structuredClone(t);
  },
  async saveTour(t) {
    await delay();
    const id = t.id ?? crypto.randomUUID();
    demoTours.set(id, { ...structuredClone(t), id });
    return id;
  },
  async deleteTour(id) {
    demoTours.delete(id);
  },
  async getCustomerOverview() {
    await delay();
    return {
      profile: { accountNumber: 'D00380', address: 'Industriestr. 12, 51429 Bergisch Gladbach', phone: '+49 2204 123450', email: 'info@bergisch-kunststoff.de', website: 'www.bergisch-kunststoff.de', industry: 'Kunststoffverarbeitung', customerType: 'Kunde', category: 'A-Kunde', revenue: '42.000.000,00 €', employees: 180, owner: 'Matthias Zinram', primaryContact: 'Thomas Müller', description: 'Langjähriger Kunde, ERP und CRM im Einsatz, Interesse an Customer Service.' },
      opportunities: [
        { id: 'o1', name: 'Erweiterung Customer Service', state: 'offen' as const, valueLabel: '48.000,00 €', value: 48000, closeDate: daysAgo(-40), probability: 60, stage: 'Angebot', owner: 'Matthias Zinram' },
        { id: 'o2', name: 'Lizenzen Sales Pro', state: 'gewonnen' as const, valueLabel: '12.500,00 €', value: 12500, closeDate: daysAgo(90), owner: 'Matthias Zinram' },
        { id: 'o3', name: 'Field Service Pilot', state: 'verloren' as const, valueLabel: '30.000,00 €', value: 30000, closeDate: daysAgo(200) },
      ],
      tickets: [
        { id: 't1', title: 'Fehler beim Rechnungsdruck', number: 'CAS-01234', state: 'aktiv' as const, status: 'In Bearbeitung', priority: 'Hoch', createdOn: daysAgo(3), owner: 'Clara Service' },
        { id: 't2', title: 'Benutzer anlegen', number: 'CAS-01198', state: 'gelöst' as const, status: 'Problem gelöst', priority: 'Normal', createdOn: daysAgo(25), owner: 'Clara Service' },
      ],
      visits: [{ id: 'v1', subject: 'Jahresgespräch 2026', date: daysAgo(20), contactName: 'Thomas Müller', reason: 1 }],
      errors: [],
    };
  },
  async getSharePointUrl() {
    return 'https://moduspresales.sharepoint.com/sites/M365BusinessFiles/Customers/D00380';
  },
  async getEmailHeader() {
    await delay();
    return { from: 'Matthias Zinram', fromAddress: 'm.zinram@modusconsult.de', to: 'mueller@bergisch-kunststoff.de; innendienst@modusconsult.de', sentAt: daysAgo(40), direction: 'ausgehend' as const, attachments: 2 };
  },
  async getActivities() {
    await delay();
    return [
      { id: 'a1', type: 'task', typeLabel: 'Aufgabe', subject: 'Angebot Lizenzen nachfassen', date: daysAgo(-3), owner: 'Anna Innendienst', state: 'offen' as const, description: 'Nach Rückmeldung zum Angebot fragen.' },
      { id: 'a2', type: 'appointment', typeLabel: 'Termin', subject: 'Jahresgespräch 2026', date: daysAgo(20), owner: 'Ich', state: 'erledigt' as const },
      { id: 'a3', type: 'phonecall', typeLabel: 'Telefonanruf', subject: 'Rückruf Ansprechpartner IT', date: daysAgo(35), owner: 'Ben Technik', state: 'erledigt' as const },
      { id: 'a4', type: 'email', typeLabel: 'E-Mail', subject: 'Unterlagen Customer Service', date: daysAgo(40), owner: 'Ich', state: 'erledigt' as const, description: '<html><head><style>p{color:red}</style></head><body><p>Hallo Herr Müller,</p><p>anbei die <b>Unterlagen</b> zum Customer Service:</p><ul><li>Produktblatt</li><li>Preisliste 2027</li></ul><p>Viele Grüße<br>Ihr MODUS-Team</p><img src=x onerror=alert(1)><script>alert(2)</script></body></html>' },
    ];
  },
  async searchUsers(q) {
    await delay(150);
    return demoUsers.filter((u) => !q || u.name.toLowerCase().includes(q.toLowerCase()));
  },
  async createCrmItem(i) {
    await delay(400);
    const title = i.kind === 'contact' ? [i.firstName, i.lastName].filter(Boolean).join(' ') : (i.subject ?? i.kind);
    return { kind: i.kind, id: crypto.randomUUID(), title, ownerName: i.ownerName, date: i.start ?? i.closeDate, createdAt: new Date().toISOString() };
  },
  async getAccounts() {
    await delay();
    return demoAccounts;
  },
  async getAccountsInArea(lat, lng, radiusKm) {
    await delay();
    return demoAccounts.filter(
      (a) => a.latitude != null && a.longitude != null && distanceKm(lat, lng, a.latitude, a.longitude) <= radiusKm,
    );
  },
  async getPlannedVisits(range) {
    await delay();
    return range ? demoPlannedVisits.filter((v) => { const d = new Date(v.start); return d >= new Date(range.from) && d <= new Date(new Date(range.to).getTime() + 86399999); }) : demoPlannedVisits;
  },
  async getQuestionnaires() {
    await delay();
    return demoQuestionnaires;
  },
  async getContacts(accountId) {
    await delay(150);
    return demoContacts[accountId] ?? [];
  },
  async listReports(search) {
    await delay();
    const s = search.trim().toLowerCase();
    const items = demoRemoteReports
      .filter((r) => !s || r.subject.toLowerCase().includes(s) || r.accountName.toLowerCase().includes(s))
      .map(({ remoteId, subject, visitDate, accountId, accountName, contactName, location, questionnaireId, reason, modifiedOn }) =>
        ({ remoteId, subject, visitDate, accountId, accountName, contactName, location, questionnaireId, reason, modifiedOn }));
    return { items };
  },
  async loadReport(remoteId) {
    await delay();
    const r = demoRemoteReports.find((x) => x.remoteId === remoteId);
    if (!r) throw new Error('Bericht nicht gefunden.');
    return {
      id: crypto.randomUUID(), remoteId, mode: r.questionnaireId ? 'questionnaire' : 'spontaneous',
      accountId: r.accountId, accountName: r.accountName, questionnaireId: r.questionnaireId ?? '',
      contactId: r.contactId, contactName: r.contactName, location: r.location, subject: r.subject, visitDate: r.visitDate,
      notes: r.notes, agreements: r.agreements, nextSteps: r.nextSteps, reason: r.reason, aiSummary: r.aiSummary,
      answers: {}, photos: [], status: 'synchronisiert', remoteModifiedOn: r.modifiedOn, updatedAt: new Date().toISOString(),
    };
  },
  async getEnvironmentVariable() {
    return undefined;
  },
  async submitReport(report) {
    await delay(800);
    return { remoteId: report.remoteId ?? `demo-${report.id}`, modifiedOn: new Date().toISOString() };
  },
};
