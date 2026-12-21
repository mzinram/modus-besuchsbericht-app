import type { DataProvider } from './provider';
import { demoAccounts, demoPlannedVisits, demoQuestionnaires } from './demoData';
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
  async getEnvironmentVariable() {
    return undefined;
  },
  async submitReport(report) {
    await delay(800);
    return `demo-${report.id}`;
  },
};
