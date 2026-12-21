import { useCallback, useState } from 'react';
import {
  HomeRegular, HomeFilled, MapRegular, MapFilled, BotSparkleRegular, BotSparkleFilled, ClipboardTaskListLtrRegular,
  PersonWalkingRegular, AddRegular, ChevronRightRegular, WifiOffRegular, ArrowSyncRegular,
} from '@fluentui/react-icons';
import { useApp } from './AppState';
import { HomePage } from './pages/HomePage';
import { MapPage } from './pages/MapPage';
import { ReportEditor } from './pages/ReportEditor';
import { CopilotPanel } from './components/CopilotPanel';
import { Avatar, Badge, Button, Dialog, ModusLogo, Notice, cx } from './components/ui';
import type { Account, VisitMode } from './domain/types';
import type { NewReportOptions } from './AppState';

type View = 'home' | 'map';

export default function App() {
  const { online, provider, reports, loadErrors, host, createReport, syncAll } = useApp();
  const [view, setView] = useState<View>('home');
  const [editing, setEditing] = useState<string>();
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const pending = reports.filter((r) => r.status === 'bereit' || r.status === 'fehler').length;

  /** Neuen Besuch beginnen – ohne Firma öffnet der Editor die Kundenauswahl */
  const startVisit = useCallback(
    async (mode: VisitMode, account?: Account, subject?: string, opts?: NewReportOptions) => {
      setQuickOpen(false);
      const r = await createReport(account, subject, {
        mode,
        ...(mode === 'spontaneous' ? { reason: 4, questionnaireName: 'Spontantermin' } : {}),
        ...opts,
      });
      setEditing(r.id);
    },
    [createReport],
  );

  const go = (v: View) => { setEditing(undefined); setView(v); };
  const editingReport = reports.find((r) => r.id === editing);
  const crumb = editing ? (editingReport?.accountName || 'Neuer Besuch') : view === 'map' ? 'Firmen in der Nähe' : 'Besuchsübersicht';

  return (
    <div className={cx('shell', editing && 'editing')}>
      <aside className="sidebar">
        <div className="brand">
          <ModusLogo size={42} />
          <div className="brand-text"><strong>Besuchsbericht</strong><span>MODUS Consult · Vertrieb</span></div>
        </div>
        <div className="nav-label">Arbeiten</div>
        <button className={cx('nav-item', !editing && view === 'home' && 'active')} onClick={() => go('home')} title="Besuchsübersicht">
          {view === 'home' && !editing ? <HomeFilled /> : <HomeRegular />}<span>Besuchsübersicht</span>
          {pending > 0 && <span className="nav-count">{pending}</span>}
        </button>
        <button className={cx('nav-item', !editing && view === 'map' && 'active')} onClick={() => go('map')} title="Karte">
          {view === 'map' && !editing ? <MapFilled /> : <MapRegular />}<span>Firmen in der Nähe</span>
        </button>
        <button className={cx('nav-item', copilotOpen && 'active')} onClick={() => setCopilotOpen(true)} title="Copilot">
          {copilotOpen ? <BotSparkleFilled /> : <BotSparkleRegular />}<span>Copilot</span>
        </button>
        <div className="nav-label">Neuer Besuch</div>
        <button className="nav-item" onClick={() => startVisit('questionnaire')} title="Besuch mit Fragebogen">
          <ClipboardTaskListLtrRegular /><span>Mit Fragebogen</span>
        </button>
        <button className="nav-item" onClick={() => startVisit('spontaneous')} title="Spontanbesuch">
          <PersonWalkingRegular /><span>Spontanbesuch</span>
        </button>
        <div className="sidebar-foot">
          {host.userName && <div className="user-chip"><Avatar name={host.userName} size={32} tone="orange" /><span>{host.userName}</span></div>}
          <span className={cx('conn', !online && 'off')} title={online ? 'Online' : 'Offline'}>
            <i /><span className="conn-text">{!online ? 'Offline – wird später übertragen' : provider.mode === 'dataverse' ? 'Verbunden mit MODUS Master' : 'Demo-Modus'}</span>
          </span>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-brand"><ModusLogo size={30} /><span>Besuchsbericht</span></div>
          <nav className="crumbs" aria-label="Pfad">
            <span>Vertrieb</span><ChevronRightRegular /><strong>{crumb}</strong>
          </nav>
          <div className="topbar-actions">
            {!online && <Badge tone="warning" dot><WifiOffRegular /> Offline</Badge>}
            {provider.mode === 'demo' && <Badge tone="info">Demo</Badge>}
            {pending > 0 && online && (
              <Button size="sm" variant="secondary" icon={<ArrowSyncRegular />} onClick={() => syncAll()}>{pending} senden</Button>
            )}
          </div>
        </header>

        <div className="scroll" id="scroll">
          <div className="container">
            {loadErrors.length > 0 && (
              <Notice tone="danger" title="Daten aus Dataverse konnten nicht geladen werden">
                {loadErrors.map((e) => <div key={e}>{e}</div>)}
              </Notice>
            )}
            {editing ? (
              <ReportEditor key={editing} reportId={editing} onBack={() => setEditing(undefined)} onNew={(m) => startVisit(m)} />
            ) : view === 'home' ? (
              <HomePage onOpenReport={setEditing} onStart={startVisit} onMap={() => go('map')} />
            ) : (
              <MapPage onStart={(a) => startVisit('spontaneous', a, `Spontanbesuch ${a.name}`)} onOpenReport={setEditing} />
            )}
          </div>
        </div>
      </div>

      <nav className="bottom-nav" aria-label="Hauptnavigation">
        <button className={cx('bn-item', view === 'home' && 'active')} onClick={() => go('home')}>
          {view === 'home' ? <HomeFilled /> : <HomeRegular />}Übersicht{pending > 0 && <span className="bn-dot">{pending}</span>}
        </button>
        <button className={cx('bn-item', view === 'map' && 'active')} onClick={() => go('map')}>
          {view === 'map' ? <MapFilled /> : <MapRegular />}Karte
        </button>
        <button className="bn-fab" onClick={() => setQuickOpen(true)} aria-label="Neuer Besuch"><AddRegular /></button>
        <button className="bn-item" onClick={() => startVisit('spontaneous')}><PersonWalkingRegular />Spontan</button>
        <button className={cx('bn-item', copilotOpen && 'active')} onClick={() => setCopilotOpen(true)}>
          {copilotOpen ? <BotSparkleFilled /> : <BotSparkleRegular />}Copilot
        </button>
      </nav>

      <Dialog
        open={quickOpen}
        title="Neuen Besuch beginnen"
        onClose={() => setQuickOpen(false)}
        actions={<Button variant="ghost" onClick={() => setQuickOpen(false)}>Abbrechen</Button>}
      >
        <div className="quick-start">
          <button className="start-card primary" onClick={() => startVisit('questionnaire')}>
            <span className="start-icon"><ClipboardTaskListLtrRegular /></span>
            <div><h3>Mit Fragebogen</h3><p>Geplanter Termin, strukturiert erfasst</p></div>
          </button>
          <button className="start-card secondary" onClick={() => startVisit('spontaneous')}>
            <span className="start-icon"><PersonWalkingRegular /></span>
            <div><h3>Spontanbesuch</h3><p>Schnell festhalten, ohne Fragebogen</p></div>
          </button>
        </div>
      </Dialog>

      <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
    </div>
  );
}
