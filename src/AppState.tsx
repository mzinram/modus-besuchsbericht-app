/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Account, GeoPosition, PlannedVisit, Questionnaire, VisitMode, VisitReport } from './domain/types';
import type { DataProvider } from './data/provider';
import { detectHost, selectProvider, type HostInfo } from './data';
import { reportStore } from './data/reportStore';
import { getCurrentPosition } from './lib/geo';
import { makeCheckIn } from './lib/checkIn';
import { buildTimeMapKey } from './lib/mapTiles';
import { appConfig } from './config/appConfig';

export interface NewReportOptions {
  appointmentId?: string;
  /** Gesprächsgrund (m365_gesprachsgrund) */
  reason?: number;
  /** Name des vorzuschlagenden Fragebogens, z. B. "Spontantermin" */
  questionnaireName?: string;
  /** Besuchsart; ohne Angabe: Spontanbesuch bei Gesprächsgrund 4, sonst mit Fragebogen */
  mode?: VisitMode;
  /** Direkt beim Kunden einchecken (Standort und Uhrzeit) */
  checkIn?: boolean;
}

interface AppState {
  host: HostInfo;
  provider: DataProvider;
  loading: boolean;
  error?: string;
  /** Fehler beim Laden einzelner Datenquellen, für den Hinweis oben in der App */
  loadErrors: string[];
  /** Azure-Maps-Schlüssel (Umgebungsvariable oder .env.local), undefined = OpenStreetMap */
  mapKey?: string;
  /** Client-IDs der Agents-SDK-Anmeldung je Agent (aus Umgebungsvariablen) */
  agentClientIds: Record<string, string>;
  accounts: Account[];
  plannedVisits: PlannedVisit[];
  questionnaires: Questionnaire[];
  reports: VisitReport[];
  position?: GeoPosition;
  positionError?: string;
  /** Netz vorhanden und nicht im Offline-Modus: Änderungen gehen direkt ins CRM */
  online: boolean;
  /** Netz technisch vorhanden */
  network: boolean;
  /** Vom Benutzer bewusst eingeschalteter Offline-Modus */
  offlineMode: boolean;
  setOfflineMode(v: boolean): void;
  locate(): Promise<GeoPosition | undefined>;
  accountById(id: string): Account | undefined;
  createReport(account: Account | undefined, subject?: string, opts?: NewReportOptions): Promise<VisitReport>;
  /** Öffnet einen Bericht aus Dataverse als bearbeitbaren lokalen Entwurf */
  openRemoteReport(remoteId: string): Promise<VisitReport>;
  saveReport(r: VisitReport): Promise<VisitReport>;
  deleteReport(id: string): Promise<void>;
  syncReport(r: VisitReport): Promise<VisitReport>;
  syncAll(): Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp außerhalb von AppStateProvider');
  return c;
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HostInfo>({ inPowerApps: false });
  const [provider, setProvider] = useState<DataProvider>(() => selectProvider({ inPowerApps: false }));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [mapKey, setMapKey] = useState<string | undefined>(buildTimeMapKey);
  const [agentClientIds, setAgentClientIds] = useState<Record<string, string>>({});
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [plannedVisits, setPlannedVisits] = useState<PlannedVisit[]>([]);
  const [questionnaires, setQuestionnaires] = useState<Questionnaire[]>([]);
  const [reports, setReports] = useState<VisitReport[]>([]);
  const [position, setPosition] = useState<GeoPosition>();
  const [positionError, setPositionError] = useState<string>();
  const [network, setOnline] = useState(navigator.onLine);
  const [offlineMode, setOfflineModeState] = useState(() => localStorage.getItem('bb.offlineMode') === '1');
  const setOfflineMode = useCallback((v: boolean) => {
    localStorage.setItem('bb.offlineMode', v ? '1' : '0');
    setOfflineModeState(v);
  }, []);
  const online = network && !offlineMode;

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const locate = useCallback(async () => {
    try {
      const p = await getCurrentPosition();
      setPosition(p);
      setPositionError(undefined);
      return p;
    } catch (e) {
      setPositionError((e as Error).message);
      return undefined;
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const h = await detectHost();
        const p = selectProvider(h);
        setHost(h);
        setProvider(p);
        // Jede Quelle einzeln: ein Fehler (z. B. fehlende Rechte auf eine Tabelle) soll den Rest nicht leeren
        const [acc, visits, qs, reps] = await Promise.allSettled([
          p.getAccounts(),
          p.getPlannedVisits(),
          p.getQuestionnaires(),
          reportStore.list(),
        ]);
        const errs: string[] = [];
        const take = <T,>(r: PromiseSettledResult<T>, label: string, set: (v: T) => void) => {
          if (r.status === 'fulfilled') set(r.value);
          else {
            const msg = (r.reason as Error)?.message ?? String(r.reason);
            errs.push(`${label}: ${msg}`);
            console.error(`[Besuchsbericht] ${label} konnten nicht geladen werden`, r.reason);
          }
        };
        take(acc, 'Firmen', setAccounts);
        take(visits, 'Termine', setPlannedVisits);
        take(qs, 'Fragebögen', setQuestionnaires);
        take(reps, 'Lokale Berichte', setReports);
        setLoadErrors(errs);
        // Kartenschlüssel nachladen; ein Fehler hier betrifft nur die Kartenbilder
        p.getEnvironmentVariable(appConfig.map.azureMapsKeyVariable)
          .then((k) => { if (k) setMapKey(k); })
          .catch((e) => console.warn('[Besuchsbericht] Azure-Maps-Schlüssel nicht lesbar', e));
        // Client-IDs für die Agent-Anmeldung (Agents SDK), falls als Umgebungsvariable gepflegt
        for (const a of appConfig.copilotAgents) {
          const v = a.agentsSdk?.clientIdVariable;
          if (!v) continue;
          p.getEnvironmentVariable(v)
            .then((id) => { if (id) setAgentClientIds((prev) => ({ ...prev, [a.id]: id.trim() })); })
            .catch(() => undefined);
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    })();
    // Standort asynchron ermitteln (State wird erst nach der Geolocation-Antwort gesetzt)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void locate();
  }, [locate]);

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const accountById = useCallback((id: string) => accountMap.get(id), [accountMap]);

  const upsertLocal = (r: VisitReport) =>
    setReports((prev) => [r, ...prev.filter((x) => x.id !== r.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));

  const saveReport = useCallback(async (r: VisitReport) => {
    const saved = await reportStore.save(r);
    upsertLocal(saved);
    return saved;
  }, []);

  const createReport = useCallback(
    async (account: Account | undefined, subject?: string, opts?: NewReportOptions) => {
      const mode: VisitMode = opts?.mode ?? (opts?.reason === 4 ? 'spontaneous' : 'questionnaire');
      const questionnaire =
        questionnaires.find((q) => opts?.questionnaireName && q.name === opts.questionnaireName) ??
        (mode === 'questionnaire' ? questionnaires[0] : undefined);
      const r: VisitReport = {
        id: crypto.randomUUID(),
        mode,
        accountId: account?.id ?? '',
        accountName: account?.name ?? '',
        location: account?.city,
        questionnaireId: questionnaire?.id ?? '',
        appointmentId: opts?.appointmentId,
        reason: opts?.reason,
        subject: subject ?? (account ? `Besuch ${account.name}` : ''),
        visitDate: new Date().toISOString(),
        notes: '',
        answers: {},
        photos: [],
        status: 'entwurf',
        updatedAt: new Date().toISOString(),
      };
      if (opts?.checkIn) {
        const p = await locate();
        if (p) r.checkIn = makeCheckIn(p, account);
      }
      return saveReport(r);
    },
    [questionnaires, saveReport, locate],
  );

  const openRemoteReport = useCallback(
    async (remoteId: string) => {
      const local = reports.find((x) => x.remoteId === remoteId);
      // Offline-Modus: ungesendete lokale Änderungen behalten. Online immer den aktuellen Stand aus dem CRM.
      if (!online && local && local.status !== 'synchronisiert') return local;
      const loaded = await provider.loadReport(remoteId, questionnaires);
      return saveReport(local ? { ...loaded, id: local.id, photos: local.photos } : loaded);
    },
    [provider, questionnaires, reports, saveReport, online],
  );

  const deleteReport = useCallback(async (id: string) => {
    await reportStore.remove(id);
    setReports((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const syncReport = useCallback(
    async (r: VisitReport) => {
      try {
        const { remoteId, modifiedOn } = await provider.submitReport(r);
        return await saveReport({ ...r, remoteId, remoteModifiedOn: modifiedOn, status: 'synchronisiert', syncError: undefined });
      } catch (e) {
        return await saveReport({ ...r, status: 'fehler', syncError: (e as Error).message });
      }
    },
    [provider, saveReport],
  );

  const syncAll = useCallback(async () => {
    for (const r of reports.filter((x) => x.status === 'bereit' || x.status === 'fehler')) {
      await syncReport(r);
    }
  }, [reports, syncReport]);

  // Automatisch synchronisieren, sobald wieder Netz da ist
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (online) void syncAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const value: AppState = {
    host, provider, loading, error, loadErrors, mapKey, agentClientIds, accounts, plannedVisits, questionnaires, reports,
    position, positionError, online, network, offlineMode, setOfflineMode, locate, accountById, createReport, openRemoteReport, saveReport, deleteReport, syncReport, syncAll,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
