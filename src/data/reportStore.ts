import { createStore, del, entries, get, set } from 'idb-keyval';
import type { VisitReport } from '../domain/types';

/**
 * Lokaler, offline-fähiger Speicher für Besuchsberichte (IndexedDB).
 * Berichte werden vor Ort sofort lokal gesichert und später synchronisiert –
 * auch bei schlechtem Netz beim Kunden geht nichts verloren.
 */
const store = createStore('besuchsbericht-db', 'reports');

export const reportStore = {
  async list(): Promise<VisitReport[]> {
    const all = await entries<string, VisitReport>(store);
    return all.map(([, r]) => r).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  get(id: string) {
    return get<VisitReport>(id, store);
  },
  async save(report: VisitReport) {
    const updated = { ...report, updatedAt: new Date().toISOString() };
    await set(report.id, updated, store);
    return updated;
  },
  remove(id: string) {
    return del(id, store);
  },
};
