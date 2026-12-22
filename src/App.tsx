import { useCallback, useState } from 'react';
import { MapRegular, BotSparkleRegular, WifiOffRegular, ArrowSyncRegular, DismissRegular } from '@fluentui/react-icons';
import { useApp } from './AppState';
import { HomePage } from './pages/HomePage';
import { MapPage } from './pages/MapPage';
import { ReportEditor } from './pages/ReportEditor';
import { CopilotPanel } from './components/CopilotPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Avatar, Badge, Button, ModusLogo, Notice, cx } from './components/ui';
import type { Account, VisitMode } from './domain/types';
import type { NewReportOptions } from './AppState';

export default function App() {
  const { online, network, offlineMode, setOfflineMode, provider, reports, loadErrors, host, createReport, syncAll } = useApp();
  const [editing, setEditing] = useState<string>();
  const [mapOpen, setMapOpen] = useState(false);
  /** Karte mit gespeicherter Tour bzw. direkt im Planungsmodus öffnen */
  const [mapTour, setMapTour] = useState<{ id?: string; plan: boolean; key: number }>({ plan: false, key: 0 });
  const [tourRefresh, setTourRefresh] = useState(0);
  const openMap = (tour?: { id?: string; plan: boolean }) => { setMapTour((m) => ({ id: tour?.id, plan: tour?.plan ?? false, key: m.key + 1 })); setMapOpen(true); };
  const [copilotOpen, setCopilotOpen] = useState(false);
  const pending = reports.filter((r) => r.status === 'bereit' || r.status === 'fehler').length;

  /** Neuen Besuch beginnen – ohne Firma öffnet der Editor die Kundenauswahl */
  const startVisit = useCallback(
    async (mode: VisitMode, account?: Account, subject?: string, opts?: NewReportOptions) => {
      setMapOpen(false);
      const r = await createReport(account, subject, {
        mode,
        ...(mode === 'spontaneous' ? { reason: 4, questionnaireName: 'Spontantermin' } : {}),
        ...opts,
      });
      setEditing(r.id);
    },
    [createReport],
  );

  const openReport = (id: string) => { setMapOpen(false); setEditing(id); };

  return (
    <div className={cx('app', editing && 'editing')}>
      <header className="topbar">
        <button className="topbar-brand" onClick={() => setEditing(undefined)} aria-label="Zur Besuchsübersicht">
          <ModusLogo size={34} />
          <span><strong>Besuchsbericht</strong><small>MODUS Consult</small></span>
        </button>
        <div className="topbar-actions">
          {offlineMode ? (
            <Button size="sm" variant="secondary" icon={<WifiOffRegular />} onClick={() => setOfflineMode(false)} title="Offline-Modus beenden und offene Berichte senden">Offline-Modus · wieder online</Button>
          ) : !network ? (
            <Badge tone="warning" dot><WifiOffRegular /> Kein Netz</Badge>
          ) : (
            <Button size="sm" variant="ghost" className="topbar-offline" icon={<WifiOffRegular />} onClick={() => setOfflineMode(true)} title="Bewusst offline arbeiten: Berichte werden lokal gespeichert und später gesendet" aria-label="Offline arbeiten" />
          )}
          {provider.mode === 'demo' && <Badge tone="info">Demo</Badge>}
          {pending > 0 && online && (
            <Button size="sm" variant="secondary" icon={<ArrowSyncRegular />} onClick={() => syncAll()}>{pending} senden</Button>
          )}
          {host.userName && <span title={host.userName}><Avatar name={host.userName} size={34} tone="navy" /></span>}
        </div>
      </header>

      <main className="scroll" id="scroll">
        <div className="container">
          {loadErrors.length > 0 && (
            <Notice tone="danger" title="Daten aus Dataverse konnten nicht geladen werden">
              {loadErrors.map((e) => <div key={e}>{e}</div>)}
            </Notice>
          )}
          <ErrorBoundary>
            {editing ? (
              <ReportEditor key={editing} reportId={editing} onBack={() => setEditing(undefined)} onNew={(m) => startVisit(m)} />
            ) : (
              <HomePage onOpenReport={openReport} onStart={startVisit} onMap={() => openMap()} onOpenTour={(id) => openMap({ id, plan: true })} onNewTour={() => openMap({ plan: true })} tourRefresh={tourRefresh} />
            )}
          </ErrorBoundary>
        </div>
      </main>

      {/* Schwebende Schnellzugriffe */}
      <div className="fabs">
        <button className="fab fab-map" onClick={() => openMap()} aria-label="Firmen in der Nähe">
          <MapRegular /><span>Firmen in der Nähe</span>
        </button>
        <button className="fab fab-copilot" onClick={() => setCopilotOpen(true)} aria-label="Copilot">
          <BotSparkleRegular /><span>Copilot</span>
        </button>
      </div>

      {mapOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Firmen in der Nähe">
          <div className="overlay-panel">
            <Button className="overlay-close" variant="secondary" pill icon={<DismissRegular />} onClick={() => setMapOpen(false)} aria-label="Karte schließen" />
            <ErrorBoundary title="Die Karte konnte nicht angezeigt werden">
              <MapPage
                key={mapTour.key}
                initialTourId={mapTour.id}
                startInPlanning={mapTour.plan}
                onTourSaved={() => setTourRefresh((n) => n + 1)}
                onStart={(a, checkIn) => startVisit('spontaneous', a, `Spontanbesuch ${a.name}`, { checkIn })}
                onOpenReport={openReport}
              />
            </ErrorBoundary>
          </div>
        </div>
      )}

      <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
    </div>
  );
}
