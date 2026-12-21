import type { DataProvider } from './provider';
import { demoAccounts, demoContacts, demoPlannedVisits, demoQuestionnaires, demoRemoteReports } from './demoData';
import { distanceKm } from '../lib/geo';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

export const demoProvider: DataProvider = {
  mode: 'demo',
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
  async getPlannedVisits() {
    await delay();
    return demoPlannedVisits;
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
      .map(({ remoteId, subject, visitDate, accountId, accountName, contactName, location, questionnaireId, modifiedOn }) =>
        ({ remoteId, subject, visitDate, accountId, accountName, contactName, location, questionnaireId, modifiedOn }));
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
